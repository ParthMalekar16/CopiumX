import { useState } from "react";

const balances = [
  { label: "Cash on hand", detail: "Available cash", amount: 0 },
  { label: "Portfolio", detail: "Crypto investments", amount: 0 },
  { label: "Prediction Bets", detail: "Bet investments", amount: 0 },
  { label: "Loan", detail: "Amount owed to the bank", amount: 0 },
];

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

function readNetWorth() {
  const [cash, portfolio, bets, loan] = balances;
  return cash.amount + portfolio.amount + bets.amount - loan.amount;
}

export function Sidebar() {
  const [summary, setSummary] = useState({ netWorth: readNetWorth(), refreshedAt: "" });

  return (
    <aside className="dashboard-sidebar" aria-label="Financial overview">
      <div className="brand">CopiumX</div>
      <section className="net-worth" aria-labelledby="net-worth-label">
        <div>
          <h2 id="net-worth-label">User Net Worth</h2>
          <strong>{dollars.format(summary.netWorth)}</strong>
        </div>
        <button type="button" className="refresh" aria-label="Refresh net worth" title="Refresh net worth"
          onClick={() => setSummary({ netWorth: readNetWorth(), refreshedAt: new Date().toLocaleTimeString() })}>
          <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 4v5h-5M4 20v-5h5M5.2 9a7.5 7.5 0 0 1 12.2-3.5L20 9M4 15l2.6 3.5A7.5 7.5 0 0 0 18.8 15"/>
          </svg>
        </button>
      </section>
      <dl className="balance-list">
        {balances.map(({ label, detail, amount }) => (
          <div key={label} className="balance-row">
            <dt>{label}<small>{detail}</small></dt>
            <dd>{dollars.format(amount)}</dd>
          </div>
        ))}
      </dl>
      <p className="refresh-status" role="status">
        {summary.refreshedAt && `Refreshed at ${summary.refreshedAt}`}
      </p>
    </aside>
  );
}
