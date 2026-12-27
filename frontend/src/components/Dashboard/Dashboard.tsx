"use client";

import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, Coins, LayoutGrid, LogOut, RefreshCw, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { clock, money, quantity, readMarket, readPortfolio, useDashboardData } from "./dashboard-data";
import { Asset, MarketTable } from "./market-table";
import "./dashboard.css";

type DashboardProps = {
  name: string;
  dark: boolean;
  themeControl: ReactNode;
  busy: boolean;
  error: string;
  onLogout: () => void;
};

const allocation = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export default function Dashboard({ name, dark, themeControl, busy, error, onLogout }: DashboardProps) {
  const [revision, setRevision] = useState(0);
  const portfolio = useDashboardData("/api/v1/portfolio", revision, readPortfolio);
  const market = useDashboardData("/api/v1/market/prices", revision, readMarket);
  const refreshing = portfolio.loading || market.loading;
  const balance = portfolio.data;
  const hasAllocation = balance && Number(balance.totalPortfolioValue) > 0;
  const investedShare = hasAllocation
    ? Math.min(1, Math.max(0, Number(balance.holdingsValue) / Number(balance.totalPortfolioValue)))
    : 0;
  const portfolioValue = (value?: string) => value !== undefined && balance ? money(value, balance.currency) : "—";
  const pnl = Number(balance?.totalUnrealizedPnl);
  const PnlIcon = pnl < 0 ? ArrowDownRight : ArrowUpRight;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();

  return (
    <main className={dark ? "dashboard dark" : "dashboard"}>
      <aside className="dashboard-sidebar">
        <a className="brand" href="#overview">CopiumX</a>
        <nav aria-label="Dashboard navigation">
          <a href="#overview"><LayoutGrid size={18} aria-hidden="true" /> Overview</a>
          <a href="#markets"><ChartNoAxesCombined size={18} aria-hidden="true" /> Markets</a>
          <a href="#holdings"><Wallet size={18} aria-hidden="true" /> Holdings</a>
        </nav>
        <div className="dashboard-profile">
          <span aria-hidden="true">{initials}</span><strong title={name}>{name}</strong>
        </div>
      </aside>
      <div className="dashboard-workspace" id="overview">
        <div className="dashboard-topbar">
          <div><h1>Overview</h1><p>Your portfolio and crypto markets at a glance.</p></div>
          <div className="dashboard-actions">
            {themeControl}
            <button type="button" className="dashboard-button logout" onClick={onLogout} disabled={busy}>
              <LogOut size={16} aria-hidden="true" /> {busy ? "Logging out…" : "Log out"}
            </button>
          </div>
        </div>
        {error && <p className="dashboard-notice" role="alert">{error}</p>}

        <section className="dashboard-summary" aria-labelledby="net-worth-heading" aria-busy={portfolio.loading}>
          <div className="dashboard-balance">
            <div className="dashboard-balance-heading">
              <h2 id="net-worth-heading"><Wallet size={18} aria-hidden="true" /> Net worth</h2>
              <button type="button" className="dashboard-button dashboard-refresh" onClick={() => setRevision((value) => value + 1)}
                disabled={refreshing}>
                <RefreshCw size={15} aria-hidden="true" /> {refreshing ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            <strong className="dashboard-total">{portfolioValue(balance?.totalPortfolioValue)}</strong>
            <p className="dashboard-balance-status" role="status">
              {portfolio.loading && !balance ? "Loading your balance…" :
                portfolio.error ? (balance ? "Showing last available balance" : "Balance unavailable") :
                portfolio.checkedAt ? `Updated at ${clock.format(portfolio.checkedAt)} · ${balance?.currency}` : ""}
            </p>
            <dl className="dashboard-balances">
              <div><dt>Cash balance</dt><dd>{portfolioValue(balance?.cashBalance)}</dd></div>
              <div><dt>Crypto value</dt><dd>{portfolioValue(balance?.holdingsValue)}</dd></div>
              <div><dt>Unrealized P&L</dt><dd className={pnl > 0 ? "gain" : pnl < 0 ? "loss" : ""}>
                {balance && pnl !== 0 && <PnlIcon size={17} aria-hidden="true" />}
                {pnl > 0 ? "+" : ""}{portfolioValue(balance?.totalUnrealizedPnl)}
              </dd></div>
            </dl>
          </div>
          <div className="dashboard-allocation">
            <h2>Asset allocation</h2>
            {hasAllocation ? (
              <>
                <div className="dashboard-ring" aria-hidden="true"
                  style={{ background: `conic-gradient(var(--accent) ${investedShare * 100}%, var(--cash) 0)` }}>
                  <div><strong>{allocation.format(investedShare)}</strong><span>in crypto</span></div>
                </div>
                <dl className="dashboard-legend">
                  <div><dt><i /> Cash</dt><dd>{allocation.format(1 - investedShare)}</dd></div>
                  <div><dt><i /> Crypto</dt><dd>{allocation.format(investedShare)}</dd></div>
                </dl>
              </>
            ) : <p className="dashboard-empty">{portfolio.loading ? "Loading allocation…" : balance ? "No balance to allocate yet." : "Allocation unavailable."}</p>}
          </div>
        </section>
        {portfolio.error && <p className="dashboard-notice" role="alert">{portfolio.error}</p>}

        <MarketTable data={market.data} loading={market.loading} error={market.error} checkedAt={market.checkedAt} />

        <section className="dashboard-panel" id="holdings" aria-labelledby="holdings-heading" aria-busy={portfolio.loading}>
          <div className="dashboard-section-title">
            <div><h2 id="holdings-heading">Your holdings</h2><p>Current positions and their unrealized returns.</p></div>
            <Coins size={23} aria-hidden="true" />
          </div>
          {balance?.holdings.length ? (
            <div className="dashboard-table-wrap">
              <table className="dashboard-table">
                <thead><tr><th scope="col">Asset</th><th scope="col">Quantity</th><th scope="col">Value</th><th scope="col">Unrealized P&L</th></tr></thead>
                <tbody>
                  {balance.holdings.map((holding) => (
                    <tr key={holding.symbol}>
                      <th scope="row"><Asset symbol={holding.symbol} name={holding.name} /></th>
                      <td>{quantity.format(Number(holding.quantity))}</td>
                      <td>{portfolioValue(holding.marketValue)}</td>
                      <td className={Number(holding.unrealizedPnl) > 0 ? "gain" : Number(holding.unrealizedPnl) < 0 ? "loss" : ""}>
                        {Number(holding.unrealizedPnl) > 0 ? "+" : ""}{portfolioValue(holding.unrealizedPnl)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="dashboard-empty">
            {portfolio.loading && !balance ? "Loading your holdings…" : balance ? "No crypto holdings yet." : "Holdings unavailable."}
          </p>}
        </section>
      </div>
    </main>
  );
}
