"use client";

import { ArrowDownRight, ArrowDownUp, ArrowUpRight, ChartNoAxesCombined, ChartCandlestick, Coins, History, LayoutGrid, LogOut, RefreshCw, Wallet } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { clock, money, quantity, readMarket, readPortfolio, useDashboardData } from "./dashboard-data";
import { readTradeHistory, readWallet, readWalletTransactions, type TradeSide } from "./account-data";
import { AccountActivity, WalletPanel } from "./account-activity";
import { Asset, MarketTable } from "./market-table";
import { TradePanel } from "./trade-panel";
import { PriceChart } from "./price-chart";
import { readChartAssets } from "./chart-feed";
import "./dashboard.css";

type DashboardProps = {
  name: string;
  dark: boolean;
  themeControl: ReactNode;
  busy: boolean;
  error: string;
  onLogout: () => void;
  onSessionExpired: () => void;
};

const allocation = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export default function Dashboard({ name, dark, themeControl, busy, error, onLogout, onSessionExpired }: DashboardProps) {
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
          <a href="#price-chart"><ChartCandlestick size={18} aria-hidden="true" /> Chart</a>
          <a href="#markets"><ChartNoAxesCombined size={18} aria-hidden="true" /> Markets</a>
          <a href="#trade"><ArrowDownUp size={18} aria-hidden="true" /> Trade</a>
          <a href="#holdings"><Coins size={18} aria-hidden="true" /> Holdings</a>
          <a href="#wallet"><Wallet size={18} aria-hidden="true" /> Wallet</a>
          <a href="#activity"><History size={18} aria-hidden="true" /> Activity</a>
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
              <button type="button" className="dashboard-button dashboard-refresh" onClick={refresh}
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

        <PriceChart assets={chartAssets} symbol={visibleChartSymbol} loading={catalog.loading || market.loading} dark={dark}
          onSelect={setChartSymbol} onBuy={(symbol) => setSelection({ symbol, side: "BUY" })} />

        <div className="dashboard-account-grid">
          <TradePanel assets={assets} holdings={balance?.holdings}
            cash={wallet.data?.balance ?? balance?.cashBalance} currency={currency}
            selection={selection} onSelection={setSelection} onComplete={tradeCompleted} onSessionExpired={onSessionExpired} />
          <WalletPanel wallet={wallet} />
        </div>

        <MarketTable data={market.data} loading={market.loading} error={market.error} checkedAt={market.checkedAt}
          onChart={setChartSymbol} onTrade={(symbol) => setSelection({ symbol, side: "BUY" })} />

        <section className="dashboard-panel" id="holdings" aria-labelledby="holdings-heading" aria-busy={portfolio.loading}>
          <div className="dashboard-section-title">
            <div><h2 id="holdings-heading">Your holdings</h2><p>Current positions and their unrealized returns.</p></div>
            <Coins size={23} aria-hidden="true" />
          </div>
          {balance?.holdings.length ? (
            <div className="dashboard-table-wrap">
              <table className="dashboard-table">
                <thead><tr><th scope="col">Asset</th><th scope="col">Quantity</th><th scope="col">Value</th><th scope="col">Unrealized P&L</th><th scope="col">Action</th></tr></thead>
                <tbody>
                  {balance.holdings.map((holding) => (
                    <tr key={holding.symbol}>
                      <th scope="row"><Asset symbol={holding.symbol} name={holding.name} /></th>
                      <td>{quantity.format(Number(holding.quantity))}</td>
                      <td>{portfolioValue(holding.marketValue)}</td>
                      <td className={Number(holding.unrealizedPnl) > 0 ? "gain" : Number(holding.unrealizedPnl) < 0 ? "loss" : ""}>
                        {Number(holding.unrealizedPnl) > 0 ? "+" : ""}{portfolioValue(holding.unrealizedPnl)}
                      </td>
                      <td><a className="dashboard-text-link" href="#trade" aria-label={`Sell ${holding.symbol}`}
                        onClick={() => setSelection({ symbol: holding.symbol, side: "SELL" })}>Sell</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="dashboard-empty">
            {portfolio.loading && !balance ? "Loading your holdings…" : balance ? "No crypto holdings yet." : "Holdings unavailable."}
          </p>}
        </section>
        <AccountActivity trades={trades} ledger={ledger} currency={currency}
          page={tradePage} onPage={setTradePage} onRefresh={refresh} />
      </div>
    </main>
  );
}
