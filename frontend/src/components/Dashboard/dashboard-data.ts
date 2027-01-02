import { useEffect, useState } from "react";
import { ApiError, apiJson, isRecord } from "../../lib/api";

export type MarketPrice = {
  symbol: string;
  name: string;
  price: number;
  priceChange24h: number | null;
};

export type Market = {
  totalAssets: number;
  prices: MarketPrice[];
};

export type Portfolio = {
  currency: string;
  cashBalance: string;
  holdingsValue: string;
  totalPortfolioValue: string;
  netWorth: string;
  loanDebt: string;
  nextLoanDueAt: string | null;
  totalUnrealizedPnl: string;
  holdings: {
    symbol: string;
    name: string;
    quantity: string;
    marketValue: string;
    unrealizedPnl: string;
  }[];
};

export function useDashboardData<T>(path: string, revision: number, read: (body: unknown) => T) {
  const [state, setState] = useState<{
    data?: T;
    error?: string;
    sessionExpired?: boolean;
    checkedAt?: Date;
    path?: string;
    revision: number;
  }>({ revision: -1 });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 25_000);
    let mounted = true;

    async function load() {
      try {
        const data = read(await apiJson(path, { signal: controller.signal }));
        if (mounted) setState({ data, path, revision, checkedAt: new Date() });
      } catch (error) {
        if (!mounted) return;
        const sessionExpired = error instanceof ApiError && error.status === 401;
        setState((previous) => ({
          data: !sessionExpired && previous.path === path ? previous.data : undefined,
          checkedAt: previous.path === path ? previous.checkedAt : undefined,
          sessionExpired,
          error: controller.signal.aborted || error instanceof TypeError ? "The connection failed. Try refreshing."
            : error instanceof Error ? error.message : "Could not load data. Try refreshing.",
          path,
          revision,
        }));
      } finally {
        window.clearTimeout(timer);
      }
    }

    void load();
    return () => {
      mounted = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [path, read, revision]);

  return {
    ...(state.path === path ? state : undefined),
    loading: state.path !== path || state.revision !== revision,
  };
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
export const isDecimal = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value));

export function invalidResponse(): never {
  throw new Error("The server returned unexpected data. Try refreshing.");
}

export function readMarket(body: unknown): Market {
  if (!isRecord(body) || body.success !== true || !isNumber(body.totalAssets) || !Array.isArray(body.prices)) {
    return invalidResponse();
  }
  if (body.totalAssets !== body.prices.length) return invalidResponse();
  const prices = body.prices.map((item: unknown) => {
    if (!isRecord(item) || typeof item.symbol !== "string" || typeof item.name !== "string" ||
        !isNumber(item.price) || (item.priceChange24h !== null && !isNumber(item.priceChange24h))) {
      return invalidResponse();
    }
    return { symbol: item.symbol, name: item.name, price: item.price, priceChange24h: item.priceChange24h };
  });
  return { totalAssets: body.totalAssets, prices };
}

export function readPortfolio(body: unknown): Portfolio {
  if (!isRecord(body) || body.success !== true || !isRecord(body.portfolio)) return invalidResponse();
  const { currency, cashBalance, holdingsValue, totalPortfolioValue, totalUnrealizedPnl, holdings, netWorth, loanDebt, nextLoanDueAt } = body.portfolio;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) || !isDecimal(cashBalance) ||
      !isDecimal(holdingsValue) || !isDecimal(totalPortfolioValue) || !isDecimal(totalUnrealizedPnl) ||
      !isDecimal(netWorth) || !isDecimal(loanDebt) ||
      (nextLoanDueAt !== null && (typeof nextLoanDueAt !== "string" || !Number.isFinite(Date.parse(nextLoanDueAt)))) ||
      !Array.isArray(holdings)) return invalidResponse();

  const positions = holdings.map((item: unknown) => {
    if (!isRecord(item) || typeof item.symbol !== "string" || typeof item.name !== "string" ||
        !isDecimal(item.quantity) || !isDecimal(item.marketValue) || !isDecimal(item.unrealizedPnl)) {
      return invalidResponse();
    }
    return { symbol: item.symbol, name: item.name, quantity: item.quantity, marketValue: item.marketValue, unrealizedPnl: item.unrealizedPnl };
  });
  return { currency, cashBalance, holdingsValue, totalPortfolioValue, netWorth, loanDebt, nextLoanDueAt, totalUnrealizedPnl, holdings: positions };
}

export function money(value: number | string, currency = "USD", quote = false) {
  const amount = Number(value);
  const smallPrice = quote && amount > 0 && amount < 0.01;
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    ...(smallPrice ? { minimumFractionDigits: 2, maximumFractionDigits: 12 } : {}),
  });
  if (smallPrice && amount < 1e-12) return `<${formatter.format(1e-12)}`;
  return formatter.format(amount);
}

export const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
export const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 12 });
export const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  signDisplay: "exceptZero",
});
