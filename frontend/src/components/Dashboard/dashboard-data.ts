import { useEffect, useState } from "react";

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
    checkedAt?: Date;
    revision: number;
  }>({ revision: -1 });

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]);

    async function load() {
      try {
        const response = await fetch(path, { cache: "no-store", signal });
        if (response.status === 401) throw new Error("Your session expired. Sign in again to see your portfolio.");
        if (!response.ok) throw new Error("Data is temporarily unavailable. Try refreshing.");
        const data = read(await response.json());
        if (!controller.signal.aborted) setState({ data, revision, checkedAt: new Date() });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState((previous) => ({
          ...previous,
          // Discard private values once the server rejects the session.
          data: error instanceof Error && error.message.startsWith("Your session expired") ? undefined : previous.data,
          error: error instanceof SyntaxError
            ? "The server returned an unreadable response. Try refreshing."
            : error instanceof Error && ["TimeoutError", "TypeError"].includes(error.name)
              ? "The connection failed. Try refreshing."
              : error instanceof Error ? error.message : "Could not load data. Try refreshing.",
          revision,
        }));
      }
    }

    void load();
    return () => controller.abort();
  }, [path, read, revision]);

  return { ...state, loading: state.revision !== revision };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isDecimal = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value));

function invalidResponse(): never {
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
  const { currency, cashBalance, holdingsValue, totalPortfolioValue, totalUnrealizedPnl, holdings } = body.portfolio;
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) || !isDecimal(cashBalance) ||
      !isDecimal(holdingsValue) || !isDecimal(totalPortfolioValue) || !isDecimal(totalUnrealizedPnl) ||
      !Array.isArray(holdings)) return invalidResponse();

  const positions = holdings.map((item: unknown) => {
    if (!isRecord(item) || typeof item.symbol !== "string" || typeof item.name !== "string" ||
        !isDecimal(item.quantity) || !isDecimal(item.marketValue) || !isDecimal(item.unrealizedPnl)) {
      return invalidResponse();
    }
    return { symbol: item.symbol, name: item.name, quantity: item.quantity, marketValue: item.marketValue, unrealizedPnl: item.unrealizedPnl };
  });
  return { currency, cashBalance, holdingsValue, totalPortfolioValue, totalUnrealizedPnl, holdings: positions };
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
export const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });
export const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  signDisplay: "exceptZero",
});
