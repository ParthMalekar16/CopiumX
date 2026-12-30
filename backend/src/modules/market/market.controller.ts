import { Request, Response } from "express";
import { getMarketPrices } from "./market.service";
import { prisma } from "../../config/database";
import { getCandles, isCandleInterval } from "./market.candles";

export async function getMarketPricesController(
    req: Request,
    res: Response
) {
    try {
        const prices = await getMarketPrices();

        return res.status(200).json({
            success: true,
            totalAssets: prices.length,
            prices,
        });

    } catch (error) {
        console.error("Market prices error:", error);

        return res.status(502).json({
            success: false,
            message: "Unable to fetch market prices",
        });
    }
}

export async function getMarketAssetsController(_req: Request, res: Response) {
    try {
        const assets = await prisma.asset.findMany({
            select: { name: true, symbol: true },
            orderBy: { name: "asc" },
        });
        return res.status(200).json({ success: true, assets });
    } catch (error) {
        console.error("Chart assets error:", error);
        return res.status(500).json({ success: false, message: "Unable to load chart assets" });
    }
}

export async function getMarketCandlesController(req: Request, res: Response) {
    const { symbol, interval } = req.query;
    if (typeof symbol !== "string" || !/^[A-Z0-9]{2,10}$/.test(symbol) || !isCandleInterval(interval)) {
        return res.status(400).json({ success: false, message: "Choose a supported asset and candle interval" });
    }

    try {
        const asset = await prisma.asset.findUnique({ where: { symbol }, select: { symbol: true } });
        if (!asset) return res.status(404).json({ success: false, message: "Asset not supported" });
    } catch (error) {
        console.error("Chart asset lookup error:", error);
        return res.status(500).json({ success: false, message: "Unable to load chart assets" });
    }

    try {
        return res.status(200).json({ success: true, ...await getCandles(symbol, interval) });
    } catch (error) {
        console.error("Market candles error:", error);
        return res.status(502).json({ success: false, message: "Chart history is temporarily unavailable" });
    }
}
