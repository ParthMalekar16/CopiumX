import { isRecord } from "../../lib/api";
import { invalidResponse } from "./dashboard-data";

export const tierKeys = ["SHORT", "STANDARD", "DEGEN"] as const;
export type BankTier = typeof tierKeys[number];
const scale = BigInt(100_000_000);
const zero = BigInt(0);

export function isBankAmount(value: unknown): value is `${number}` {
  return typeof value === "string" && /^\d+(\.\d{1,8})?$/.test(value);
}

const isBankDate = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

export function units(amount: `${number}`) {
  const [whole, decimals = ""] = amount.split(".");
  return BigInt(whole) * scale + BigInt(decimals.padEnd(8, "0"));
}

export function amountText(amount: bigint): `${number}` {
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(8, "0").replace(/0+$/, "");
  return `${whole}${fraction ? `.${fraction}` : ""}` as `${number}`;
}

export function inputAmount(amount: string) {
  return isBankAmount(amount) && amount.split(".", 1)[0].length <= 12 && units(amount) > zero ? amount : null;
}

export function maturityPayment(amount: `${number}`, rate: `${number}`) {
  const principal = units(amount);
  return amountText(principal + (principal * units(rate) + scale / BigInt(2)) / scale);
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 8 });
export const bankMoney = (amount: `${number}`) => usd.format(amount);

function readTier(value: unknown) {
  if (!isRecord(value) || typeof value.label !== "string" ||
      typeof value.durationMs !== "number" || !Number.isSafeInteger(value.durationMs) || value.durationMs <= 0 ||
      !isBankAmount(value.interestRate)) return invalidResponse();
  return { label: value.label, durationMs: value.durationMs, interestRate: value.interestRate };
}

export function readLoan(value: unknown) {
  if (!isRecord(value)) return invalidResponse();
  const { id, tier, status, originalPrincipal, principal, accruedInterest, totalDue, createdAt, dueAt, repaidAt, liquidatedAt } = value;
  if (typeof id !== "string" || (tier !== "SHORT" && tier !== "STANDARD" && tier !== "DEGEN") ||
      (status !== "ACTIVE" && status !== "REPAID" && status !== "LIQUIDATED") ||
      !isBankAmount(originalPrincipal) || !isBankAmount(principal) || !isBankAmount(accruedInterest) || !isBankAmount(totalDue) ||
      !isBankDate(createdAt) || !isBankDate(dueAt) || (repaidAt !== null && !isBankDate(repaidAt)) ||
      (liquidatedAt !== null && !isBankDate(liquidatedAt))) return invalidResponse();
  return { id, tier, status, originalPrincipal, principal, accruedInterest, totalDue, createdAt, dueAt, repaidAt, liquidatedAt } as const;
}

export function readBank(body: unknown) {
  if (!isRecord(body) || body.success !== true || !isRecord(body.bank)) return invalidResponse();
  const { serverTime, cashBalance, totalDebt, maxBorrow, borrowCapacity, borrowUnavailable, tiers, active, history } = body.bank;
  if (!isBankDate(serverTime) || !isBankAmount(cashBalance) || !isBankAmount(totalDebt) ||
      !isBankAmount(maxBorrow) || !isBankAmount(borrowCapacity) ||
      (borrowUnavailable !== null && typeof borrowUnavailable !== "string") ||
      !isRecord(tiers) || !Array.isArray(active) || !Array.isArray(history)) return invalidResponse();
  return {
    serverTime, cashBalance, totalDebt, maxBorrow, borrowCapacity, borrowUnavailable,
    tiers: { SHORT: readTier(tiers.SHORT), STANDARD: readTier(tiers.STANDARD), DEGEN: readTier(tiers.DEGEN) },
    active: active.map(readLoan), history: history.map(readLoan),
  };
}
