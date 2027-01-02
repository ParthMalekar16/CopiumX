
import "dotenv/config";
import { prisma } from "../../config/database";
import { getCachedPriceSnapshot, setCachedPriceSnapshot } from "./market.cache";
import type { MarketPrice, MarketPriceSnapshot } from "./market.types";
import Decimal from "decimal.js";
import { LosslessNumber, parse } from "lossless-json";

const COINGECKO_API_URL =
    "https://api.coingecko.com/api/v3/simple/price";

let pendingSnapshot: Promise<MarketPriceSnapshot> | undefined;

export async function getMarketPrices(): Promise<MarketPrice[]> {
    const { quotes } = await getMarketPriceSnapshot();
    return quotes.map(({ symbol, name, price, priceChange24h }) => {
        const numericPrice = Number(price);
        if (!Number.isFinite(numericPrice) || numericPrice <= 0) throw new Error(`Price unavailable for ${symbol}`);
        return { symbol, name, price: numericPrice, priceChange24h };
    });
}

export async function getMarketPriceSnapshot(): Promise<MarketPriceSnapshot> {
    const cachedSnapshot = getCachedPriceSnapshot();

    if (cachedSnapshot) {
        console.log("Market cache: HIT");
        return cachedSnapshot;
    }

    if (!pendingSnapshot) {
        pendingSnapshot = loadMarketPriceSnapshot().then((snapshot) => {
            setCachedPriceSnapshot(snapshot);
            return snapshot;
        }).finally(() => {
            pendingSnapshot = undefined;
        });
    }
    return pendingSnapshot;
}

async function loadMarketPriceSnapshot(): Promise<MarketPriceSnapshot> {
    const apiKey = process.env.COINGECKO_API_KEY;

    // Get all supported cryptocurrencies from our database.
    const assets = await prisma.asset.findMany({
        select: {
            symbol: true,
            name: true,
            coingeckoId: true,
        },
    });

    if (assets.length === 0) {
        return { fetchedAt: Date.now(), quotes: [] };
    }
    if (!apiKey) {
        throw new Error("COINGECKO_API_KEY is not configured");
    }

    // Prepare the CoinGecko request.
    const params = new URLSearchParams({
        ids: assets.map((asset) => asset.coingeckoId).join(","),
        vs_currencies: "usd",
        include_24hr_change: "true",
        include_last_updated_at: "true",
        precision: "full",
    });

    const response = await fetch(
        `${COINGECKO_API_URL}?${params.toString()}`,
        {
            headers: {
                "x-cg-demo-api-key": apiKey,
            },
            signal: AbortSignal.timeout(10000),
        }
    );

    if (!response.ok) {
        throw new Error(
            `CoinGecko API error: ${response.status}`
        );
    }

    const marketData = parse(await response.text()) as Record<string, {
        usd?: unknown;
        usd_24h_change?: unknown;
        last_updated_at?: unknown;
    } | undefined> | null;
    const quotes = assets.map(({ symbol, name, coingeckoId }) => {
        const quote = marketData?.[coingeckoId];
        const price = quote?.usd instanceof LosslessNumber ? new Decimal(quote.usd.value) : null;
        const change = quote?.usd_24h_change instanceof LosslessNumber ? Number(quote.usd_24h_change.value) : null;
        const seconds = quote?.last_updated_at instanceof LosslessNumber ? Number(quote.last_updated_at.value) : null;
        return {
            symbol,
            name,
            price: price?.isFinite() && price.gt(0) ? price.toString() : null,
            priceChange24h: change !== null && Number.isFinite(change) ? change : null,
            updatedAt: seconds !== null && Number.isSafeInteger(seconds) && seconds > 0
                ? seconds * 1000
                : null,
        };
    });

    return { fetchedAt: Date.now(), quotes };
}


export async function getFreshMarketPrice(symbol: string): Promise<Decimal> {
    const apiKey = process.env.COINGECKO_API_KEY;

    if (!apiKey) {
        throw new Error("COINGECKO_API_KEY is not configured");
    }

    const asset = await prisma.asset.findUnique({
        where: { symbol },
    });

    if (!asset) {
        throw new Error("Unsupported cryptocurrency");
    }

    const params = new URLSearchParams({
        ids: asset.coingeckoId,
        vs_currencies: "usd",
    });

    const response = await fetch(
        `${COINGECKO_API_URL}?${params.toString()}`,
        {
            headers: {
                "x-cg-demo-api-key": apiKey,
            },
            signal: AbortSignal.timeout(10000),
        }
    );

    if (!response.ok) {
        throw new Error(`CoinGecko API error: ${response.status}`);
    }

    const marketData = await response.json();
    const price = marketData[asset.coingeckoId]?.usd;

    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        throw new Error(`Invalid market price for ${symbol}`);
    }

    return new Decimal(String(price));
}

