"use client";

import { ChevronDown, LogOut, Menu, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DashboardNavigation, Sidebar } from "../components/Sidebar/sidebar";
import { money, readMarket, readPortfolio, useDashboardData } from "../components/Dashboard/dashboard-data";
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
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const nextLoanDueAt = portfolio.data?.nextLoanDueAt;
  useEffect(() => {
    if (!nextLoanDueAt || portfolio.loading) return;
    const untilDue = Date.parse(nextLoanDueAt) - Date.now();
    const delay = untilDue >= 0 ? Math.min(15_000, untilDue + 100) : 5_000;
    const timer = window.setTimeout(refresh, delay);
    return () => window.clearTimeout(timer);
  }, [nextLoanDueAt, portfolio.loading, revision, refresh]);
  const tradeCompleted = () => {
    setTradePage(1);
    refresh();
  };
  const balance = portfolio.data;
  const currency = wallet.data?.currency ?? balance?.currency ?? "USD";
  return { dark, portfolio, market, catalog, wallet, ledger, trades, tradePage, setTradePage,
    refreshing, assets, chartAssets, visibleChartSymbol, setChartSymbol, selection, setSelection,
    revision, refresh, tradeCompleted, balance, currency, onSessionExpired };
}

const DashboardContext = createContext<ReturnType<typeof useDashboardState> | null>(null);

export function useDashboard() {
  const state = useContext(DashboardContext);
  if (!state) throw new Error("Dashboard layout is missing");
  return state;
}

function MobileDashboardHeader({ name, themeControl, busy, onLogout }: Pick<DashboardProps, "name" | "themeControl" | "busy" | "onLogout">) {
  const { balance, portfolio, refreshing, refresh } = useDashboard();
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const closeDrawer = () => drawer.current?.close();

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const amount = (value?: string) => balance && value !== undefined ? money(value, balance.currency) : "—";

  return (
    <div className="dashboard-mobile-header">
      <div className="dashboard-mobile-bar">
        <button type="button" className="dashboard-button" aria-label="Open navigation" aria-expanded={open}
          aria-controls="dashboard-mobile-drawer" onClick={() => { drawer.current?.showModal(); setOpen(true); }}>
          <Menu size={20} aria-hidden="true" />
        </button>
        <Link className="brand" href="/">CopiumX</Link>
        {themeControl}
      </div>
      <section className="dashboard-mobile-worth" aria-label="Net worth summary" aria-busy={portfolio.loading}>
        <div className="dashboard-mobile-worth-heading">
          <div><span>Net worth</span><strong>{amount(balance?.netWorth)}</strong></div>
          <button type="button" className="dashboard-button" aria-label="Refresh net worth" onClick={refresh} disabled={refreshing}>
            <RefreshCw size={17} aria-hidden="true" />
          </button>
        </div>
        {portfolio.error && <p role="status">{balance ? "Showing last available balance" : "Balance unavailable"}</p>}
        <details>
          <summary>Balance breakdown <ChevronDown size={16} aria-hidden="true" /></summary>
          <dl>
            <div><dt>Cash on hand</dt><dd>{amount(balance?.cashBalance)}</dd></div>
            <div><dt>Portfolio</dt><dd>{amount(balance?.holdingsValue)}</dd></div>
            <div><dt>Prediction bets</dt><dd aria-label="Unavailable">—</dd></div>
            <div><dt><Link href="/bank">Loan</Link></dt><dd>{amount(balance?.loanDebt)}</dd></div>
          </dl>
        </details>
      </section>
      <dialog ref={drawer} className="dashboard-mobile-drawer" id="dashboard-mobile-drawer" aria-label="CopiumX navigation"
        onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}>
        <div className="dashboard-mobile-drawer-content">
          <div className="dashboard-mobile-drawer-heading">
            <strong>{name}</strong>
            <button type="button" className="dashboard-button" aria-label="Close navigation" onClick={closeDrawer}><X size={20} aria-hidden="true" /></button>
          </div>
          <DashboardNavigation onNavigate={closeDrawer} />
          <button type="button" className="dashboard-button" onClick={() => { closeDrawer(); onLogout(); }} disabled={busy}>
            <LogOut size={16} aria-hidden="true" /> {busy ? "Logging out…" : "Log out"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

export function AppLayout({ children, name, dark, themeControl, busy, error, onLogout, onSessionExpired }: DashboardProps & { children: ReactNode }) {
  const pathname = usePathname();
  const route = routes.find(({ href }) => href === pathname) ?? routes[0];
  const state = useDashboardState(dark, onSessionExpired);
  const [dismissedLiquidation, setDismissedLiquidation] = useState<string>();
  const liquidation = state.wallet.data?.liquidation;
  return (
    <DashboardContext.Provider value={state}>
      <main className={dark ? "dashboard dark" : "dashboard"}>
        <MobileDashboardHeader name={name} themeControl={themeControl} busy={busy} onLogout={onLogout} />
        <Sidebar name={name} balance={state.balance} />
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
        {liquidation && liquidation.id !== dismissedLiquidation && (
          <div className="dashboard-notice bank-liquidation-notice" role="alert">
            <p><strong>Liquidated!</strong> An overdue loan was settled from your cash and any holdings sold. <Link href="/bank">View loan history</Link></p>
            <button type="button" className="dashboard-button" onClick={() => setDismissedLiquidation(liquidation.id)}>Dismiss</button>
          </div>
        )}

          {children}
        </div>
      </main>
    </DashboardContext.Provider>
  );
}

