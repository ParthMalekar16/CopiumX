"use client";

import { LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Sidebar } from "../components/Sidebar/sidebar";
import { readMarket, readPortfolio, useDashboardData } from "../components/Dashboard/dashboard-data";
import { readTradeHistory, readWallet, readWalletTransactions, type TradeSide } from "../components/Dashboard/account-data";
import { readChartAssets } from "../components/Dashboard/chart-feed";
import { routes } from "./routes";
import "../components/Dashboard/dashboard.css";

type DashboardProps = {
  name: string;
  dark: boolean;
  themeControl: ReactNode;
  busy: boolean;
  error: string;
  onLogout: () => void;
  onSessionExpired: () => void;
};

function useDashboardState(dark: boolean, onSessionExpired: () => void) {
  const [revision, setRevision] = useState(0);
  const [tradePage, setTradePage] = useState(1);
  const [chartSymbol, setChartSymbol] = useState("BTC");
  const [selection, setSelection] = useState<{ symbol: string; side: TradeSide } | null>(null);
  const portfolio = useDashboardData("/api/v1/portfolio", revision, readPortfolio);
  const market = useDashboardData("/api/v1/market/prices", revision, readMarket);
  const catalog = useDashboardData("/api/v1/market/assets", revision, readChartAssets);
  const wallet = useDashboardData("/api/v1/wallet", revision, readWallet);
  const ledger = useDashboardData("/api/v1/wallet/transactions", revision, readWalletTransactions);
  const trades = useDashboardData(`/api/v1/trades?page=${tradePage}&limit=10`, revision, readTradeHistory);
  const sessionExpired = portfolio.sessionExpired || wallet.sessionExpired || ledger.sessionExpired || trades.sessionExpired;
  useEffect(() => {
    if (sessionExpired) onSessionExpired();
  }, [sessionExpired, onSessionExpired]);

  const refreshing = portfolio.loading || market.loading || wallet.loading;
  const assets = market.data?.prices ?? [];
  const chartAssets = catalog.data ?? assets;
  const visibleChartSymbol = chartAssets.some((asset) => asset.symbol === chartSymbol)
    ? chartSymbol : chartAssets[0]?.symbol ?? "";
  const refresh = () => setRevision((value) => value + 1);
  const tradeCompleted = () => {
    setTradePage(1);
    refresh();
  };
  const balance = portfolio.data;
  const currency = wallet.data?.currency ?? balance?.currency ?? "USD";
  return { dark, portfolio, market, catalog, wallet, ledger, trades, tradePage, setTradePage,
    refreshing, assets, chartAssets, visibleChartSymbol, setChartSymbol, selection, setSelection,
    refresh, tradeCompleted, balance, currency, onSessionExpired };
}

const DashboardContext = createContext<ReturnType<typeof useDashboardState> | null>(null);

export function useDashboard() {
  const state = useContext(DashboardContext);
  if (!state) throw new Error("Dashboard layout is missing");
  return state;
}

export function AppLayout({ children, name, dark, themeControl, busy, error, onLogout, onSessionExpired }: DashboardProps & { children: ReactNode }) {
  const pathname = usePathname();
  const route = routes.find(({ href }) => href === pathname) ?? routes[0];
  const state = useDashboardState(dark, onSessionExpired);
  return (
    <DashboardContext.Provider value={state}>
      <main className={dark ? "dashboard dark" : "dashboard"}>
        <Sidebar name={name} />
        <div className="dashboard-workspace">
        <div className="dashboard-topbar">
          <div><h1>{route.label}</h1><p>{route.description}</p></div>
          <div className="dashboard-actions">
            {themeControl}
            <button type="button" className="dashboard-button logout" onClick={onLogout} disabled={busy}>
              <LogOut size={16} aria-hidden="true" /> {busy ? "Logging out…" : "Log out"}
            </button>
          </div>
        </div>
        {error && <p className="dashboard-notice" role="alert">{error}</p>}

          {children}
        </div>
      </main>
    </DashboardContext.Provider>
  );
}

