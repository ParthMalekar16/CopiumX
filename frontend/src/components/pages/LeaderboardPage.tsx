"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useDashboard } from "../../layouts/AppLayout";
import { isRecord } from "../../lib/api";
import { activityDate } from "../Dashboard/account-data";
import { invalidResponse, useDashboardData } from "../Dashboard/dashboard-data";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const signedMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", signDisplay: "exceptZero" });
const percent = new Intl.NumberFormat("en-US", {
  style: "unit",
  unit: "percent",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  signDisplay: "exceptZero",
});

const isAmount = (value: unknown): value is `${number}` =>
  typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value);

function readLeaderboard(body: unknown) {
  if (!isRecord(body) || body.success !== true || !isRecord(body.leaderboard)) return invalidResponse();
  const { initialBalance, priceSnapshotAt, unrankedCount, entries } = body.leaderboard;
  if (!isAmount(initialBalance) || !Array.isArray(entries) ||
      typeof unrankedCount !== "number" || !Number.isSafeInteger(unrankedCount) || unrankedCount < 0 ||
      (priceSnapshotAt !== null && (typeof priceSnapshotAt !== "string" || !Number.isFinite(Date.parse(priceSnapshotAt))))) {
    return invalidResponse();
  }

  const rows = entries.map((entry: unknown, index) => {
    if (!isRecord(entry)) return invalidResponse();
    const { rank, username, displayName, holdingsValue, totalPortfolioValue, totalProfitLoss, returnPercentage } = entry;
    if (rank !== index + 1 || typeof username !== "string" ||
        (displayName !== null && typeof displayName !== "string") ||
        !isAmount(holdingsValue) || !isAmount(totalPortfolioValue) || !isAmount(totalProfitLoss) || !isAmount(returnPercentage)) {
      return invalidResponse();
    }
    return { rank, username, displayName, holdingsValue, totalPortfolioValue, totalProfitLoss, returnPercentage };
  });
  return { initialBalance, priceSnapshotAt, unrankedCount, rows };
}

export default function LeaderboardPage() {
  const { onSessionExpired } = useDashboard();
  const [revision, setRevision] = useState(0);
  const { data, error, loading, sessionExpired } = useDashboardData("/api/v1/leaderboard", revision, readLeaderboard);

  useEffect(() => {
    if (sessionExpired) onSessionExpired();
  }, [sessionExpired, onSessionExpired]);

  return (
    <section className="dashboard-panel" aria-labelledby="rankings-heading" aria-busy={loading}>
      <div className="dashboard-section-title">
        <div>
          <h2 id="rankings-heading">Portfolio rankings</h2>
          {data && <p>Returns include cash and holdings, measured from a {money.format(data.initialBalance)} starting balance.</p>}
        </div>
      </div>
      <div className="dashboard-market-tools">
        {data?.priceSnapshotAt && <p className="dashboard-market-time">Price snapshot · {activityDate.format(new Date(data.priceSnapshotAt))}</p>}
        <button className="dashboard-button" type="button" disabled={loading} onClick={() => setRevision((value) => value + 1)}>
          <RefreshCw size={15} aria-hidden="true" /> {loading ? "Loading…" : "Refresh rankings"}
        </button>
      </div>
      {error && <p className="dashboard-notice" role="alert">{error}{data ? " Showing the last available rankings." : ""}</p>}
      {!!data?.unrankedCount && (
        <p className="dashboard-notice" role="status">
          {data.unrankedCount === 1 ? "1 trader is" : `${data.unrankedCount} traders are`} awaiting a complete portfolio valuation.
        </p>
      )}
      {data?.rows.length ? (
        <div className="dashboard-table-wrap">
          <table className="dashboard-table dashboard-leaderboard-table" aria-labelledby="rankings-heading">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col" className="leaderboard-trader">Trader</th>
                <th scope="col">Holdings value</th>
                <th scope="col">Portfolio value</th>
                <th scope="col">Total profit / loss</th>
                <th scope="col" aria-sort="descending">Return</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((entry) => {
                const tone = entry.totalProfitLoss === "0" ? undefined : entry.totalProfitLoss.startsWith("-") ? "loss" : "gain";
                return (
                  <tr key={entry.username}>
                    <td>{entry.rank}</td>
                    <th scope="row" className="leaderboard-trader">
                      <div className="dashboard-ledger-name">
                        <strong>{entry.displayName?.trim() || `@${entry.username}`}</strong>
                        {entry.displayName?.trim() && <small>@{entry.username}</small>}
                      </div>
                    </th>
                    <td>{money.format(entry.holdingsValue)}</td>
                    <td>{money.format(entry.totalPortfolioValue)}</td>
                    <td className={tone}>{signedMoney.format(entry.totalProfitLoss)}</td>
                    <td className={tone}>{percent.format(entry.returnPercentage)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : data && (
        <p className="dashboard-empty">
          {data.unrankedCount ? "Rankings will appear when complete portfolio values are available." : "No traders have completed a trade yet."}
        </p>
      )}
    </section>
  );
}
