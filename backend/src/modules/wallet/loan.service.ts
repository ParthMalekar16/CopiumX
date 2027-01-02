import Decimal from "decimal.js";
import { prisma } from "../../config/database";
import type { Loan, LoanTier } from "../../generated/prisma/client";
import { assertLoanAccountCurrent, loanAccountState, LoanError, lockLoanWallet, openLoanHoldings, requireLoanPrice, withLoanPrices, type LoanPrices } from "./loan.account";
import { settleLoansOnRead, settleOverdueLoans } from "./loan.liquidation";
import { activeLoanDebt, applyLoanPayment, LOAN_TIERS, LoanDecimal, loanAmounts, loanMoney } from "./loan.math";

const MAX_WALLET_BALANCE = "999999999999.99999999";

function borrowLimit(cash: Decimal, holdings: Awaited<ReturnType<typeof openLoanHoldings>>, debt: Decimal, prices: LoanPrices) {
    const assets = holdings.reduce((value, holding) => value.plus(loanMoney(
        requireLoanPrice(prices, holding.asset.symbol).mul(holding.quantity.toString()),
    )), cash);
    const capacity = LoanDecimal.max(0, assets.minus(debt).mul(3));
    return { capacity, available: LoanDecimal.max(0, capacity.minus(debt)).toDecimalPlaces(8, Decimal.ROUND_DOWN) };
}

function serializeLoan(loan: Loan, now: Date) {
    const { principal, interestDue, debt } = loanAmounts(loan, now);
    return {
        id: loan.id,
        tier: loan.tier,
        status: loan.status,
        originalPrincipal: loan.originalPrincipal.toString(),
        principal: principal.toFixed(),
        accruedInterest: interestDue.toFixed(),
        totalDue: debt.toFixed(),
        interestRate: loan.interestRate.toString(),
        createdAt: loan.createdAt,
        dueAt: loan.dueAt,
        repaidAt: loan.repaidAt,
        liquidatedAt: loan.liquidatedAt,
    };
}

export async function getLoans(userId: string) {
    await settleLoansOnRead(userId);
    const { wallet, holdings, loans } = await loanAccountState(userId);
    const now = new Date();
    const active = loans.filter((loan) => loan.status === "ACTIVE");
    const debt = activeLoanDebt(active, now);
    const pendingLiquidation = active.some((loan) => loan.dueAt < now);
    let capacity = new LoanDecimal(0);
    let available = new LoanDecimal(0);
    let borrowUnavailable = pendingLiquidation ? "Liquidation is waiting for current prices." : null;
    if (!borrowUnavailable) {
        try {
            const limit = await withLoanPrices(async (prices) => borrowLimit(new LoanDecimal(wallet.balance.toString()), holdings, debt, prices));
            capacity = limit.capacity;
            available = limit.available;
        } catch (error) {
            if (!(error instanceof LoanError && error.status === 503)) throw error;
            borrowUnavailable = error.message;
        }
    }
    return {
        serverTime: now,
        cashBalance: wallet.balance.toString(),
        totalDebt: debt.toFixed(),
        maxBorrow: available.toFixed(),
        borrowCapacity: capacity.toFixed(),
        borrowUnavailable,
        tiers: LOAN_TIERS,
        active: active.map((loan) => serializeLoan(loan, now)),
        history: loans.filter((loan) => loan.status !== "ACTIVE")
            .sort((a, b) => (b.repaidAt ?? b.liquidatedAt ?? b.dueAt).getTime() - (a.repaidAt ?? a.liquidatedAt ?? a.dueAt).getTime())
            .map((loan) => serializeLoan(loan, now)),
    };
}

export async function borrow(userId: string, input: { amount: string; tier: LoanTier }) {
    await settleOverdueLoans(userId);
    return withLoanPrices((prices) => prisma.$transaction(async (tx) => {
        const wallet = await lockLoanWallet(tx, userId);
        const now = new Date();
        await assertLoanAccountCurrent(tx, userId, now);
        const holdings = await openLoanHoldings(tx, userId);
        const active = await tx.loan.findMany({ where: { userId, status: "ACTIVE" } });
        const cash = new LoanDecimal(wallet.balance.toString());
        const { available } = borrowLimit(cash, holdings, activeLoanDebt(active, now), prices);
        const room = new LoanDecimal(MAX_WALLET_BALANCE).minus(cash);
        const amount = input.amount === "max" ? LoanDecimal.min(available, room) : new LoanDecimal(input.amount);
        if (amount.lte(0) || amount.gt(available)) {
            throw new LoanError(409, `Available borrowing limit is USD ${available.toFixed()}.`);
        }
        if (amount.gt(room)) throw new LoanError(409, "This loan would exceed your wallet balance limit.");
        const principal = amount.toFixed(8);

        const tier = LOAN_TIERS[input.tier];
        const loan = await tx.loan.create({ data: {
            userId, tier: input.tier, originalPrincipal: principal, principal, interestRate: tier.interestRate,
            createdAt: now, dueAt: new Date(now.getTime() + tier.durationMs), lastInterestCalcAt: now,
        } });
        const updated = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: principal } } });
        await tx.ledgerEntry.create({ data: {
            walletId: wallet.id, type: "LOAN_BORROW", amount: principal, balanceAfter: updated.balance,
            description: `${tier.label} bank loan funded`, referenceId: loan.id,
        } });
        return serializeLoan(loan, now);
    }));
}

export async function repay(userId: string, loanId: string, input: string) {
    await settleOverdueLoans(userId);
    return prisma.$transaction(async (tx) => {
        const wallet = await lockLoanWallet(tx, userId);
        const now = new Date();
        await assertLoanAccountCurrent(tx, userId, now);
        const loan = await tx.loan.findFirst({ where: { id: loanId, userId } });
        if (!loan) throw new LoanError(404, "Loan not found.");
        if (loan.status !== "ACTIVE") throw new LoanError(409, "This loan is already closed.");

        const amounts = loanAmounts(loan, now);
        const cash = new LoanDecimal(wallet.balance.toString());
        const requested = input === "max" ? cash : new LoanDecimal(input);
        const payment = LoanDecimal.min(requested, amounts.debt);
        if (payment.lte(0)) throw new LoanError(409, "No cash is available for repayment.");
        if (payment.gt(cash)) throw new LoanError(409, "Insufficient cash for this repayment.");

        const paidOff = payment.eq(amounts.debt);
        const updated = await tx.loan.update({ where: { id: loan.id }, data: {
            ...applyLoanPayment(amounts, payment), lastInterestCalcAt: now,
            ...(paidOff ? { status: "REPAID", repaidAt: now } : {}),
        } });
        const balance = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { decrement: payment.toFixed(8) } } });
        await tx.ledgerEntry.create({ data: {
            walletId: wallet.id, type: "LOAN_REPAYMENT", amount: payment.negated().toFixed(8), balanceAfter: balance.balance,
            description: paidOff ? "Bank loan paid off" : "Partial bank loan repayment", referenceId: loan.id,
        } });
        return serializeLoan(updated, now);
    });
}
