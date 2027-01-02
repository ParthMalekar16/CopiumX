"use client";

import { useDashboard } from "../../layouts/AppLayout";
import { ArrowDownRight, ArrowUpRight, Coins, RefreshCw, Wallet } from "lucide-react";
import Link from "next/link";
import { clock, money, quantity } from "../Dashboard/dashboard-data";
import { Asset } from "../Dashboard/market-table";

const allocation = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });


export default function OverviewPage() {
  const { portfolio, balance, refreshing, refresh, setSelection } = useDashboard();
  const hasAllocation = balance && Number(balance.totalPortfolioValue) > 0;
  const investedShare = hasAllocation
    ? Math.min(1, Math.max(0, Number(balance.holdingsValue) / Number(balance.totalPortfolioValue)))
    : 0;
  const portfolioValue = (value?: string) => value !== undefined && balance ? money(value, balance.currency) : "—";
  const pnl = Number(balance?.totalUnrealizedPnl);
  const PnlIcon = pnl < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <>
        <section className="dashboard-summary" aria-labelledby="net-worth-heading" aria-busy={portfolio.loading}>
          <div className="dashboard-balance">
            <div className="dashboard-balance-heading">
              <h2 id="net-worth-heading"><Wallet size={18} aria-hidden="true" /> Net worth</h2>
              <button type="button" className="dashboard-button dashboard-refresh" onClick={refresh}
                disabled={refreshing}>
                <RefreshCw size={15} aria-hidden="true" /> {refreshing ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            <strong className="dashboard-total">{portfolioValue(balance?.netWorth)}</strong>
            <p className="dashboard-balance-status" role="status">
              {portfolio.loading && !balance ? "Loading your balance…" :
                portfolio.error ? (balance ? "Showing last available balance" : "Balance unavailable") :
                portfolio.checkedAt ? `Updated at ${clock.format(portfolio.checkedAt)} · ${balance?.currency}` : ""}
            </p>
            <dl className="dashboard-balances">
              <div><dt>Cash balance</dt><dd>{portfolioValue(balance?.cashBalance)}</dd></div>
              <div><dt>Crypto value</dt><dd>{portfolioValue(balance?.holdingsValue)}</dd></div>
              <div><dt><Link href="/bank">Loan liability</Link></dt><dd>{portfolioValue(balance?.loanDebt)}</dd></div>
              <div><dt>Current Gain / Loss</dt><dd className={pnl > 0 ? "gain" : pnl < 0 ? "loss" : ""}>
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

        <section className="dashboard-panel" id="holdings" aria-labelledby="holdings-heading" aria-busy={portfolio.loading}>
          <div className="dashboard-section-title">
            <div><h2 id="holdings-heading">Your holdings</h2><p>Current bad decisions and their purely imaginary profits.</p></div>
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
                      <td><Link className="dashboard-text-link" href="/wallet#trade" aria-label={`Sell ${holding.symbol}`}
                        onClick={() => setSelection({ symbol: holding.symbol, side: "SELL" })}>Sell</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="dashboard-empty">
            {portfolio.loading && !balance ? "Loading your holdings…" : balance ? "No crypto holdings yet." : "Holdings unavailable."}
          </p>}
        </section>
    </>
  );
}
