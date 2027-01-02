import Decimal from "decimal.js";
import type { Loan } from "../../generated/prisma/client";

export const LoanDecimal = Decimal.clone({ precision: 60 });
export const LOAN_TIERS = {
    SHORT: { label: "Short", durationMs: 24 * 60 * 60 * 1000, interestRate: "0.05" },
    STANDARD: { label: "Standard", durationMs: 72 * 60 * 60 * 1000, interestRate: "0.12" },
    DEGEN: { label: "Degen", durationMs: 7 * 24 * 60 * 60 * 1000, interestRate: "0.25" },
} as const;

export function loanMoney(value: Decimal) {
    return value.toDecimalPlaces(8, Decimal.ROUND_HALF_UP);
}

export function loanAmounts(loan: Loan, now: Date) {
    const principal = new LoanDecimal(loan.principal.toString());
    const accrued = new LoanDecimal(loan.accruedInterest.toString());
    const elapsed = Math.max(0, Math.min(now.getTime(), loan.dueAt.getTime()) - loan.lastInterestCalcAt.getTime());
    const term = loan.dueAt.getTime() - loan.createdAt.getTime();
    const interest = loan.status === "ACTIVE" && term > 0
        ? accrued.plus(principal.mul(loan.interestRate.toString()).mul(elapsed).div(term))
        : accrued;
    const interestDue = loanMoney(interest);
    return { principal, interest, interestDue, debt: principal.plus(interestDue) };
}

export function activeLoanDebt(loans: Loan[], now: Date) {
    return loans.reduce((total, loan) => total.plus(loanAmounts(loan, now).debt), new LoanDecimal(0));
}

export function applyLoanPayment(amounts: ReturnType<typeof loanAmounts>, amount: Decimal) {
    const interestPaid = LoanDecimal.min(amount, amounts.interestDue);
    return {
        principal: amounts.principal.minus(amount.minus(interestPaid)).toFixed(8),
        accruedInterest: amount.eq(amounts.debt)
            ? "0"
            : LoanDecimal.max(0, amounts.interest.minus(interestPaid)).toFixed(24),
    };
}
