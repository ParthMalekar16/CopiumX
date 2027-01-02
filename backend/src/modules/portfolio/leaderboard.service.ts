import Decimal from "decimal.js";
import { prisma } from "../../config/database";
import { getMarketPriceSnapshot } from "../market/market.service";
import { INITIAL_VIRTUAL_BALANCE } from "../wallet/wallet.constants";
import { activeLoanDebt } from "../wallet/loan.math";

const MAX_PRICE_AGE_MS = 5 * 60 * 1000;

export async function getLeaderboard() {
    const users = await prisma.$transaction((tx) => tx.user.findMany({
        where: { trades: { some: {} } },
        select: {
            id: true,
            username: true,
            displayName: true,
            wallet: { select: { balance: true, currency: true } },
            loans: { where: { status: "ACTIVE" } },
            holdings: {
                where: { quantity: { gt: 0 } },
                select: { quantity: true, asset: { select: { symbol: true } } },
            },
        },
    }), { isolationLevel: "RepeatableRead" });

    const snapshot = users.some(({ wallet, holdings }) => wallet?.currency === "USD" && holdings.length)
        ? await getMarketPriceSnapshot().catch((error: unknown) => {
            console.warn("Leaderboard prices unavailable:", error);
            return null;
        })
        : null;

    const prices = new Map<string, Decimal>();
    const now = Date.now();
    // Holdings have up to 18 whole and 12 fractional digits. Allow for
    // the full quote precision and carries when summing the portfolio.
    let wholeDigits = 18;
    let fractionalDigits = 12;
    for (const quote of snapshot?.quotes ?? []) {
        if (quote.price === null || quote.updatedAt === null ||
            quote.updatedAt > now || now - quote.updatedAt > MAX_PRICE_AGE_MS) continue;
        const price = new Decimal(quote.price);
        prices.set(quote.symbol, price);
        wholeDigits = Math.max(wholeDigits, 18 + price.e + 1);
        fractionalDigits = Math.max(fractionalDigits, 12 + price.decimalPlaces());
    }
    const Valuation = Decimal.clone({ precision: wholeDigits + fractionalDigits + String(prices.size + 1).length });
    const initialBalance = new Valuation(INITIAL_VIRTUAL_BALANCE);

    const portfolios = users.flatMap(({ id, username, displayName, wallet, holdings, loans }) => {
        if (wallet?.currency !== "USD") return [];

        let holdingsValue = new Valuation(0);
        for (const { quantity, asset } of holdings) {
            const price = prices.get(asset.symbol);
            if (!price) return [];
            holdingsValue = holdingsValue.plus(new Valuation(quantity.toString()).mul(price));
        }

        const totalPortfolioValue = holdingsValue.plus(wallet.balance.toString()).minus(activeLoanDebt(loans, new Date(now)));
        const totalProfitLoss = totalPortfolioValue.minus(initialBalance);
        const returnPercentage = totalProfitLoss.div(initialBalance).mul(100);
        return [{ id, username, displayName, holdingsValue, totalPortfolioValue, totalProfitLoss, returnPercentage }];
    });

    portfolios.sort((a, b) => b.returnPercentage.comparedTo(a.returnPercentage)
        || b.totalPortfolioValue.comparedTo(a.totalPortfolioValue)
        || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

    return {
        initialBalance: INITIAL_VIRTUAL_BALANCE,
        priceSnapshotAt: snapshot ? new Date(snapshot.fetchedAt).toISOString() : null,
        unrankedCount: users.length - portfolios.length,
        entries: portfolios.map(({ username, displayName, holdingsValue, totalPortfolioValue, totalProfitLoss, returnPercentage }, index) => ({
            rank: index + 1,
            username,
            displayName,
            holdingsValue: holdingsValue.toFixed(),
            totalPortfolioValue: totalPortfolioValue.toFixed(),
            totalProfitLoss: totalProfitLoss.toFixed(),
            returnPercentage: returnPercentage.toFixed(),
        })),
    };
}
