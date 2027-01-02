CREATE TYPE "LoanTier" AS ENUM ('SHORT', 'STANDARD', 'DEGEN');
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVE', 'REPAID', 'LIQUIDATED');

ALTER TYPE "LedgerEntryType" ADD VALUE 'LOAN_BORROW';
ALTER TYPE "LedgerEntryType" ADD VALUE 'LOAN_REPAYMENT';
ALTER TYPE "LedgerEntryType" ADD VALUE 'LOAN_LIQUIDATION';

CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tier" "LoanTier" NOT NULL,
    "originalPrincipal" DECIMAL(20,8) NOT NULL,
    "principal" DECIMAL(20,8) NOT NULL,
    "accruedInterest" DECIMAL(36,24) NOT NULL DEFAULT 0,
    "interestRate" DECIMAL(5,4) NOT NULL,
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "repaidAt" TIMESTAMP(3),
    "liquidatedAt" TIMESTAMP(3),
    "lastInterestCalcAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Loan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "Loan_userId_status_dueAt_idx" ON "Loan"("userId", "status", "dueAt");
CREATE INDEX "Loan_status_dueAt_idx" ON "Loan"("status", "dueAt");
