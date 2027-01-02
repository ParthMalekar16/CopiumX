import { isRecord } from "../../lib/api";
import { invalidResponse, isDecimal } from "./dashboard-data";

export type TradeSide = "BUY" | "SELL";

const isSide = (value: unknown): value is TradeSide => value === "BUY" || value === "SELL";
const isDate = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function readWallet(body: unknown) {
  if (!isRecord(body) || body.success !== true || !isRecord(body.wallet)) return invalidResponse();
  const { currency, balance, updatedAt, latestLiquidation } = body.wallet;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) || !isDecimal(balance) || !isDate(updatedAt)) {
    return invalidResponse();
  }
  let liquidation: { id: string; liquidatedAt: string } | null = null;
  if (latestLiquidation != null) {
    if (!isRecord(latestLiquidation) || typeof latestLiquidation.id !== "string" || !isDate(latestLiquidation.liquidatedAt)) {
      return invalidResponse();
    }
    liquidation = { id: latestLiquidation.id, liquidatedAt: latestLiquidation.liquidatedAt };
  }
  return { currency, balance, updatedAt, liquidation };
}

export function readWalletTransactions(body: unknown) {
  if (!isRecord(body) || body.success !== true || !Array.isArray(body.transactions) ||
      body.totalTransactions !== body.transactions.length) return invalidResponse();
  return body.transactions.map((entry: unknown) => {
    if (!isRecord(entry)) return invalidResponse();
    const { id, type, amount, balanceAfter, description, createdAt } = entry;
    if (typeof id !== "string" || typeof type !== "string" || !isDecimal(amount) ||
        !isDecimal(balanceAfter) || (description !== null && typeof description !== "string") ||
        !isDate(createdAt)) return invalidResponse();
    return { id, type, amount, balanceAfter, description, createdAt };
  });
}

export function readTradeHistory(body: unknown) {
  if (!isRecord(body) || body.success !== true || !Array.isArray(body.trades) ||
      !isRecord(body.pagination)) return invalidResponse();
  const { currentPage, totalTrades, totalPages, hasNextPage, hasPreviousPage } = body.pagination;
  if (!isCount(currentPage) || currentPage < 1 || !isCount(totalTrades) || !isCount(totalPages) ||
      typeof hasNextPage !== "boolean" || typeof hasPreviousPage !== "boolean") return invalidResponse();

  const trades = body.trades.map((entry: unknown) => {
    if (!isRecord(entry) || !isRecord(entry.asset)) return invalidResponse();
    const { id, side, quantity, price, total, realizedPnl, executedAt, asset } = entry;
    if (typeof id !== "string" || !isSide(side) || !isDecimal(quantity) || !isDecimal(price) ||
        !isDecimal(total) || (realizedPnl !== null && !isDecimal(realizedPnl)) || !isDate(executedAt) ||
        typeof asset.symbol !== "string" || typeof asset.name !== "string") return invalidResponse();
    return { id, side, quantity, price, total, realizedPnl, executedAt, symbol: asset.symbol, name: asset.name };
  });
  return { trades, currentPage, totalTrades, totalPages, hasNextPage, hasPreviousPage };
}

export function readTradeReceipt(body: unknown) {
  if (!isRecord(body) || body.success !== true || !isRecord(body.trade)) return invalidResponse();
  const { tradeId, symbol, side, quantity, price, total, remainingBalance, realizedPnl } = body.trade;
  if (typeof tradeId !== "string" || typeof symbol !== "string" || !isSide(side) || !isDecimal(quantity) ||
      !isDecimal(price) || !isDecimal(total) || !isDecimal(remainingBalance) ||
      (realizedPnl !== null && !isDecimal(realizedPnl))) return invalidResponse();
  return { tradeId, symbol, side, quantity, price, total, remainingBalance, realizedPnl };
}

export const activityDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });
