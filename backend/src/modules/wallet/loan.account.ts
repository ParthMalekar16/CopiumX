import { prisma } from "../../config/database";
import type { Prisma } from "../../generated/prisma/client";
import { getMarketPriceSnapshot } from "../market/market.service";
import { LoanDecimal } from "./loan.math";

export class LoanError extends Error {
    constructor(public readonly status: number, message: string) {
        super(message);
    }
}

class NeedLoanPrices extends Error {}
export type LoanPrices = Awaited<ReturnType<typeof loadLoanPrices>> | undefined;

async function loadLoanPrices() {
    try {
        const snapshot = await getMarketPriceSnapshot();
        const now = Date.now();
        return new Map(snapshot.quotes.flatMap((quote) =>
            quote.price !== null && quote.updatedAt !== null &&
            quote.updatedAt <= now && now - quote.updatedAt <= 5 * 60 * 1000
                ? [[quote.symbol, new LoanDecimal(quote.price)] as const]
                : []));
    } catch {
        return new Map<string, InstanceType<typeof LoanDecimal>>();
    }
}

export function requireLoanPrice(prices: LoanPrices, symbol: string) {
    if (!prices) throw new NeedLoanPrices();
    const price = prices.get(symbol);
    if (!price) throw new LoanError(503, "Waiting for current prices to value your holdings. Try again shortly.");
    return price;
}

export async function withLoanPrices<T>(run: (prices: LoanPrices) => Promise<T>) {
    try {
        return await run(undefined);
    } catch (error) {
        if (!(error instanceof NeedLoanPrices)) throw error;
        return run(await loadLoanPrices());
    }
}

export async function lockLoanWallet(tx: Prisma.TransactionClient, userId: string) {
    await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`;
    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new LoanError(404, "Wallet not found.");
    if (wallet.currency !== "USD") throw new LoanError(409, "Bank loans require a USD wallet.");
    return wallet;
}

export function openLoanHoldings(db: Prisma.TransactionClient, userId: string) {
    return db.holding.findMany({
        where: { userId, quantity: { gt: 0 } },
        include: { asset: { select: { symbol: true } } },
        orderBy: { assetId: "asc" },
    });
}

export function overdueLoans(userId: string, now: Date) {
    return { userId, status: "ACTIVE" as const, dueAt: { lt: now } };
}

export async function assertLoanAccountCurrent(tx: Prisma.TransactionClient, userId: string, now: Date) {
    if (await tx.loan.findFirst({ where: overdueLoans(userId, now), select: { id: true } })) {
        throw new LoanError(409, "A loan is overdue. Refresh after liquidation settles.");
    }
}

export function loanAccountState(userId: string) {
    return prisma.$transaction(async (tx) => {
        const wallet = await tx.wallet.findUnique({ where: { userId } });
        if (!wallet) throw new LoanError(404, "Wallet not found.");
        const holdings = await openLoanHoldings(tx, userId);
        const loans = await tx.loan.findMany({ where: { userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
        return { wallet, holdings, loans };
    }, { isolationLevel: "RepeatableRead" });
}
