import Link from "next/link";
import { ArrowLeft, ArrowRight, History, Wallet } from "lucide-react";
import { useState } from "react";
import { activityDate, type readTradeHistory, type readWallet, type readWalletTransactions } from "./account-data";
import { money, quantity } from "./dashboard-data";
import { Asset } from "./market-table";

type Resource<T> = { data?: T; loading: boolean; error?: string };
type WalletData = ReturnType<typeof readWallet>;
type Ledger = ReturnType<typeof readWalletTransactions>;
type Trades = ReturnType<typeof readTradeHistory>;

const activityLabels: Record<string, string> = {
  INITIAL_FUNDING: "Starting balance",
  DEPOSIT: "Deposit",
  WITHDRAWAL: "Withdrawal",
  TRADE_BUY: "Buy",
  TRADE_SELL: "Sell",
  ADJUSTMENT: "Adjustment",
  LOAN_BORROW: "Bank loan",
  LOAN_REPAYMENT: "Loan repayment",
  LOAN_LIQUIDATION: "Loan liquidation",
};

function signedMoney(value: string, currency: string) {
  return `${Number(value) > 0 ? "+" : ""}${money(value, currency, true)}`;
}

function direction(value: string) {
  const amount = Number(value);
  return amount > 0 ? "gain" : amount < 0 ? "loss" : "";
}

export function WalletPanel({ wallet }: { wallet: Resource<WalletData> }) {
  return (
    <section className="dashboard-panel dashboard-wallet" id="wallet" aria-labelledby="wallet-heading" aria-busy={wallet.loading}>
      <div className="dashboard-section-title">
        <div><h2 id="wallet-heading">Wallet</h2><p>Cash waiting to be vaporized.</p></div>
        <Wallet size={23} aria-hidden="true" />
      </div>
      <div className="dashboard-wallet-body">
        <p className="dashboard-wallet-label">Available cash</p>
        <strong>{wallet.data ? money(wallet.data.balance, wallet.data.currency) : "—"}</strong>
        {wallet.data && <p className="dashboard-wallet-label">As of {activityDate.format(new Date(wallet.data.updatedAt))}</p>}
        {wallet.error && <p className="dashboard-notice" role="alert">{wallet.error}{wallet.data ? " Showing the last available balance." : ""}</p>}
        {!wallet.data && wallet.loading && <p role="status">Loading wallet…</p>}
        <Link className="dashboard-text-link" href="/activity">View account activity <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}

type ActivityProps = {
  trades: Resource<Trades>;
  ledger: Resource<Ledger>;
  currency: string;
  page: number;
  onPage: (page: number) => void;
  onRefresh: () => void;
};

export function AccountActivity({ trades, ledger, currency, page, onPage, onRefresh }: ActivityProps) {
  const [view, setView] = useState<"trades" | "wallet">("trades");
  const [walletPage, setWalletPage] = useState(1);
  const pageSize = 10;
  const walletPages = Math.max(1, Math.ceil((ledger.data?.length ?? 0) / pageSize));
  const visibleWalletPage = Math.min(walletPage, walletPages);
  const walletRows = ledger.data?.slice((visibleWalletPage - 1) * pageSize, visibleWalletPage * pageSize);
  const showingTrades = view === "trades";
  const active = showingTrades ? trades : ledger;
  const tradePage = trades.data?.currentPage ?? page;
  const pageLabel = showingTrades
    ? (trades.data ? `Page ${tradePage} of ${Math.max(1, trades.data.totalPages)}` : `Page ${tradePage}`)
    : `Page ${visibleWalletPage} of ${walletPages}`;

  return (
    <section className="dashboard-panel" id="activity" aria-labelledby="activity-heading" aria-busy={active.loading}>
      <div className="dashboard-section-title">
        <div><h2 id="activity-heading">Account activity</h2><p>Review executed trades and cash movements.</p></div>
        <History size={23} aria-hidden="true" />
      </div>
      <div className="dashboard-market-tools">
        <div className="dashboard-filters" role="group" aria-label="Activity type">
          <button type="button" aria-pressed={showingTrades} onClick={() => setView("trades")}>Trades</button>
          <button type="button" aria-pressed={!showingTrades} onClick={() => setView("wallet")}>Wallet transactions</button>
        </div>
        <button className="dashboard-button" type="button" disabled={active.loading} onClick={onRefresh}>Refresh activity</button>
      </div>
      {active.error && <p className="dashboard-notice" role="alert">{active.error}{active.data ? " Showing the last available results." : ""}</p>}
      {showingTrades ? (
        trades.data?.trades.length ? <div className="dashboard-table-wrap">
          <table className="dashboard-table dashboard-activity-table" aria-label="Trade history">
            <thead><tr><th scope="col">Asset</th><th scope="col">Side</th><th scope="col">Quantity</th><th scope="col">Price</th><th scope="col">Total</th><th scope="col">Realized P&L</th><th scope="col">Executed</th></tr></thead>
            <tbody>
              {trades.data.trades.map((trade) => <tr key={trade.id}>
                <th scope="row"><Asset name={trade.name} symbol={trade.symbol} /></th>
                <td>{trade.side === "BUY" ? "Buy" : "Sell"}</td>
                <td>{quantity.format(Number(trade.quantity))}</td>
                <td>{money(trade.price, currency, true)}</td>
                <td>{money(trade.total, currency, true)}</td>
                <td className={trade.realizedPnl === null ? "" : direction(trade.realizedPnl)}>
                  {trade.realizedPnl === null ? "—" : signedMoney(trade.realizedPnl, currency)}
                </td>
                <td>{activityDate.format(new Date(trade.executedAt))}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : <p className="dashboard-empty">{trades.loading ? "Loading trades…" :
          trades.data ? (trades.data.totalTrades ? "No trades on this page." : "No trades yet.") : "Trade history unavailable."}</p>
      ) : (
        walletRows?.length ? <div className="dashboard-table-wrap">
          <table className="dashboard-table dashboard-activity-table" aria-label="Wallet transactions">
            <thead><tr><th scope="col">Transaction</th><th scope="col">Amount</th><th scope="col">Balance after</th><th scope="col">Time</th></tr></thead>
            <tbody>
              {walletRows.map((entry) => <tr key={entry.id}>
                <th scope="row"><div className="dashboard-ledger-name"><strong>{activityLabels[entry.type] ?? entry.type}</strong>
                  {entry.description && <small>{entry.description}</small>}</div></th>
                <td className={direction(entry.amount)}>{signedMoney(entry.amount, currency)}</td>
                <td>{money(entry.balanceAfter, currency)}</td>
                <td>{activityDate.format(new Date(entry.createdAt))}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : <p className="dashboard-empty">{ledger.loading ? "Loading transactions…" :
          ledger.data ? "No wallet transactions yet." : "Wallet transactions unavailable."}</p>
      )}
      {(showingTrades ? tradePage > 1 || Boolean(trades.data?.hasNextPage) : walletPages > 1) && (
        <div className="dashboard-pagination">
          <button className="dashboard-button" type="button" disabled={active.loading || (showingTrades ? tradePage <= 1 : visibleWalletPage <= 1)}
            onClick={() => showingTrades ? onPage(tradePage - 1) : setWalletPage(visibleWalletPage - 1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Previous
          </button>
          <span role="status">{pageLabel}</span>
          <button className="dashboard-button" type="button" disabled={active.loading || (showingTrades ? !trades.data?.hasNextPage : visibleWalletPage >= walletPages)}
            onClick={() => showingTrades ? onPage(tradePage + 1) : setWalletPage(visibleWalletPage + 1)}>
            Next <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
