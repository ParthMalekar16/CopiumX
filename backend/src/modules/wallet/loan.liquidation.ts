import Decimal from "decimal.js";
import { prisma } from "../../config/database";
import type { Loan, Prisma, Wallet } from "../../generated/prisma/client";
import { LoanError, lockLoanWallet, openLoanHoldings, overdueLoans, requireLoanPrice, withLoanPrices, type LoanPrices } from "./loan.account";
import { applyLoanPayment, LoanDecimal, loanAmounts, loanMoney } from "./loan.math";

async function sellForDebt(
    tx: Prisma.TransactionClient, wallet: Wallet, loan: Loan, cash: Decimal, debt: Decimal,
    prices: LoanPrices, timestamp: () => Date,
) {
    const holdings = await openLoanHoldings(tx, wallet.userId);
    let missingPrice: LoanError | undefined;
    for (const holding of holdings) {
        if (cash.gte(debt)) break;
        let price: Decimal;
        try {
            price = requireLoanPrice(prices, holding.asset.symbol);
        } catch (error) {
            if (!(error instanceof LoanError)) throw error;
            missingPrice = error;
            continue;
        }
        const owned = new LoanDecimal(holding.quantity.toString());
        const needed = debt.minus(cash).div(price).toDecimalPlaces(12, Decimal.ROUND_UP);
        const quantity = LoanDecimal.min(owned, needed);
        const proceeds = loanMoney(quantity.mul(price));
        if (quantity.eq(owned)) await tx.holding.delete({ where: { id: holding.id } });
        else await tx.holding.update({ where: { id: holding.id }, data: { quantity: owned.minus(quantity).toFixed(12) } });
        const trade = await tx.trade.create({ data: {
            userId: wallet.userId,
            assetId: holding.assetId,
            side: "SELL",
            quantity: quantity.toFixed(12),
            price: loanMoney(price).toFixed(8),
            total: proceeds.toFixed(8),
            realizedPnl: proceeds.minus(loanMoney(quantity.mul(holding.averageBuyPrice.toString()))).toFixed(8),
            idempotencyKey: `loan:${loan.id}:${holding.id}`,
            executedAt: timestamp(),
        } });
        cash = cash.plus(proceeds);
        await tx.ledgerEntry.create({ data: {
            walletId: wallet.id, type: "TRADE_SELL", amount: proceeds.toFixed(8), balanceAfter: cash.toFixed(8),
            description: `Sold ${quantity.toFixed()} ${holding.asset.symbol} for loan liquidation`, referenceId: trade.id,
            createdAt: timestamp(),
        } });
    }
    if (cash.lt(debt) && missingPrice) throw missingPrice;
    return cash;
}

export async function settleOverdueLoans(userId: string) {
    if (!(await prisma.loan.findFirst({ where: overdueLoans(userId, new Date()), select: { id: true } }))) return;

    await withLoanPrices((prices) => prisma.$transaction(async (tx) => {
        const wallet = await lockLoanWallet(tx, userId);
        const now = new Date();
        const overdue = await tx.loan.findMany({
            where: overdueLoans(userId, now), orderBy: [{ dueAt: "asc" }, { id: "asc" }],
        });
        if (!overdue.length) return;

        let cash = new LoanDecimal(wallet.balance.toString());
        let eventIndex = 0;
        const timestamp = () => new Date(now.getTime() + eventIndex++);
        for (const loan of overdue) {
            const amounts = loanAmounts(loan, now);
            if (cash.lt(amounts.debt)) cash = await sellForDebt(tx, wallet, loan, cash, amounts.debt, prices, timestamp);
            const collected = LoanDecimal.min(cash, amounts.debt);
            cash = cash.minus(collected);
            await tx.loan.update({ where: { id: loan.id }, data: {
                ...applyLoanPayment(amounts, collected),
                status: "LIQUIDATED", liquidatedAt: now, lastInterestCalcAt: loan.dueAt,
            } });
            await tx.ledgerEntry.create({ data: {
                walletId: wallet.id, type: "LOAN_LIQUIDATION", amount: collected.negated().toFixed(8),
                balanceAfter: cash.toFixed(8), referenceId: loan.id, createdAt: timestamp(),
                description: collected.lt(amounts.debt)
                    ? `Loan liquidated. USD ${amounts.debt.minus(collected).toFixed()} written off.`
                    : "Loan liquidated after its due date.",
            } });
        }
        await tx.wallet.update({ where: { id: wallet.id }, data: { balance: cash.toFixed(8) } });
    }));
}

export async function settleLoansOnRead(userId: string) {
    try {
        await settleOverdueLoans(userId);
    } catch (error) {
        if (!(error instanceof LoanError && error.status === 503)) throw error;
    }
}

export function startLoanLiquidationJob() {
    let running = false;
    const timer = setInterval(async () => {
        if (running) return;
        running = true;
        try {
            let cursor: string | undefined;
            const cutoff = new Date();
            for (;;) {
                const batch: { id: string }[] = await prisma.user.findMany({
                    where: { id: { gt: cursor }, loans: { some: { status: "ACTIVE", dueAt: { lt: cutoff } } } },
                    select: { id: true }, orderBy: { id: "asc" }, take: 25,
                });
                if (!batch.length) break;
                for (const { id } of batch) {
                    await settleLoansOnRead(id).catch((error: unknown) => console.error("Loan settlement failed:", error));
                }
                cursor = batch.at(-1)?.id;
            }
        } catch (error) {
            console.error("Loan settlement scan failed:", error);
        } finally {
            running = false;
        }
    }, 30_000);
    timer.unref();
    return () => clearInterval(timer);
}
