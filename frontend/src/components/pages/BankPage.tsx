"use client";

import { Landmark } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useDashboard } from "../../layouts/AppLayout";
import { ApiError, apiJson, isRecord, jsonPost } from "../../lib/api";
import { amountText, bankMoney, inputAmount, maturityPayment, readBank, readLoan, tierKeys, units, type BankTier } from "../Dashboard/bank-data";
import { invalidResponse, useDashboardData } from "../Dashboard/dashboard-data";

const dueDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "medium" });
const termDescriptions = { SHORT: "Low risk", STANDARD: "Balanced", DEGEN: "High risk" };
const quickAmounts = [{ label: "25%", divisor: 4 }, { label: "50%", divisor: 2 }, { label: "MAX", divisor: 1 }];

function countdown(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds % 60).padStart(2, "0")}s`;
}

export default function BankPage() {
  const { revision, refresh, onSessionExpired, wallet } = useDashboard();
  const [poll, setPoll] = useState(0);
  const { data, error, loading, checkedAt, sessionExpired } = useDashboardData("/api/loans", revision + poll, readBank);
  const [clock, setClock] = useState(() => Date.now());
  const [tier, setTier] = useState<BankTier>("STANDARD");
  const [amount, setAmount] = useState("");
  const [borrowMax, setBorrowMax] = useState(false);
  const [repayId, setRepayId] = useState<string>();
  const [repayAmount, setRepayAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);
  const noticedLiquidation = useRef<string>(undefined);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (sessionExpired) onSessionExpired();
  }, [sessionExpired, onSessionExpired]);

  useEffect(() => {
    if (loading || busy) return;
    const timer = window.setTimeout(() => setPoll((value) => value + 1), 5000);
    return () => window.clearTimeout(timer);
  }, [loading, busy, poll, revision]);

  const newestLiquidation = data?.history.find((loan) => loan.status === "LIQUIDATED")?.id;
  const latestWalletLiquidation = wallet.data?.liquidation?.id;
  useEffect(() => {
    if (newestLiquidation && newestLiquidation !== latestWalletLiquidation && newestLiquidation !== noticedLiquidation.current) {
      noticedLiquidation.current = newestLiquidation;
      refresh();
    }
  }, [newestLiquidation, latestWalletLiquidation, refresh]);

  async function submit(path: string, body: object, successMessage: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const response = await apiJson(path, jsonPost(body));
      if (!isRecord(response) || response.success !== true) return invalidResponse();
      const loan = readLoan(response.loan);
      setMessage(loan.status === "REPAID" ? "Loan paid off." : successMessage);
      return true;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setActionError(failure instanceof Error ? failure.message : "Loan request failed.");
      return false;
    } finally {
      refresh();
      setBusy(false);
      inFlight.current = false;
    }
  }

  const selectedTier = data?.tiers[tier];
  const displayedAmount = borrowMax ? data?.maxBorrow ?? "" : amount;
  const borrowAmount = borrowMax ? data?.maxBorrow : inputAmount(amount);
  const withinLimit = !!data && !!borrowAmount && units(borrowAmount) > BigInt(0) && units(borrowAmount) <= units(data.maxBorrow);
  const now = data && checkedAt ? Date.parse(data.serverTime) + Math.max(0, clock - checkedAt.getTime()) : clock;
  const capacity = data ? units(data.borrowCapacity) : BigInt(0);
  const availableShare = capacity > BigInt(0) && data
    ? Number(units(data.maxBorrow) * BigInt(1000) / capacity) / 10
    : 0;

  async function submitBorrow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!borrowAmount || !withinLimit || data?.borrowUnavailable) return;
    if (await submit("/api/loans", { amount: borrowMax ? "max" : borrowAmount, tier }, "Loan funded. Cash is available now.")) {
      setBorrowMax(false);
      setAmount("");
    }
  }

  async function submitRepayment(id: string, value: string) {
    if (await submit(`/api/loans/${id}/repay`, { amount: value }, "Repayment applied.")) {
      setRepayId(undefined);
      setRepayAmount("");
    }
  }

  return (
    <div className="bank-page">
      {actionError && <p className="dashboard-notice" role="alert">{actionError}</p>}
      {message && <p className="bank-success" role="status">{message}</p>}
      {error && <p className="dashboard-notice" role="alert">{error}{data ? " Showing the last available loan data." : ""}</p>}
      {!data && loading && <p className="dashboard-empty" role="status">Loading bank account…</p>}

      {data && (
        <section className="dashboard-panel" aria-labelledby="bank-borrow-heading">
          <div className="dashboard-section-title">
            <div><h2 id="bank-borrow-heading">Borrow cash</h2><p>Loans accrue simple interest. Overdue balances trigger liquidation.</p></div>
            <Landmark size={23} aria-hidden="true" />
          </div>
          <form className="bank-form" onSubmit={submitBorrow}>
            <div className="bank-limit">
              <div><label htmlFor="bank-available">Max borrowable</label><strong>{bankMoney(data.maxBorrow)}</strong></div>
              <progress id="bank-available" value={availableShare} max={100} />
              <p>Of {bankMoney(data.borrowCapacity)} borrowing capacity · {bankMoney(data.totalDebt)} active debt</p>
              {data.borrowUnavailable && <p className="loss" role="status">{data.borrowUnavailable}</p>}
            </div>

            <fieldset className="bank-tiers" disabled={busy}>
              <legend>Loan tier</legend>
              {tierKeys.map((key) => {
                const option = data.tiers[key];
                const hours = option.durationMs / 3_600_000;
                return (
                  <label key={key}>
                    <input type="radio" name="bank-tier" value={key} checked={tier === key} onChange={() => setTier(key)} />
                    <span><strong>{option.label}</strong><small>{hours > 72 ? `${hours / 24} days` : `${hours}h`} · {amountText(units(option.interestRate) * BigInt(100))}% total</small><small>{termDescriptions[key]}</small></span>
                  </label>
                );
              })}
            </fieldset>

            <div className="bank-amount">
              <label htmlFor="bank-borrow-amount">Amount in USD</label>
              <input id="bank-borrow-amount" inputMode="decimal" maxLength={21} value={displayedAmount} onChange={(event) => {
                setBorrowMax(false);
                setAmount(event.target.value);
              }} disabled={busy} placeholder="0.00" required />
              <div className="bank-actions" aria-label="Quick fill">
                {quickAmounts.map(({ label, divisor }) => (
                  <button key={label} type="button" className="dashboard-button" disabled={busy || units(data.maxBorrow) === BigInt(0)}
                    aria-pressed={label === "MAX" ? borrowMax : undefined}
                    onClick={() => {
                      setBorrowMax(label === "MAX");
                      setAmount(amountText(units(data.maxBorrow) / BigInt(divisor)));
                    }}>{label}</button>
                ))}
              </div>
            </div>

            {displayedAmount && !withinLimit && <p className="loss">Enter a positive amount within your borrowing limit.</p>}
            {borrowMax && <p>MAX uses your borrowing limit at funding.</p>}
            {selectedTier && borrowAmount && withinLimit && (
              <dl className="bank-values bank-preview">
                <div><dt>Full-term repayment</dt><dd>{bankMoney(maturityPayment(borrowAmount, selectedTier.interestRate))}</dd></div>
                <div><dt>Due if borrowed now</dt><dd>{dueDate.format(now + selectedTier.durationMs)}</dd></div>
              </dl>
            )}
            <button className="dashboard-button bank-primary" type="submit"
              disabled={busy || !withinLimit || !!data.borrowUnavailable}>Borrow cash</button>
          </form>
        </section>
      )}

      {data && (
        <section className="dashboard-panel" aria-labelledby="bank-active-heading">
          <div className="dashboard-section-title">
            <div><h2 id="bank-active-heading">Active loans</h2><p>{bankMoney(data.cashBalance)} cash on hand · {bankMoney(data.totalDebt)} total owed</p></div>
          </div>
          {!data.active.length && <p className="dashboard-empty">No active loans.</p>}
          <div className="bank-active-list">
            {data.active.map((loan) => {
              const due = Date.parse(loan.dueAt);
              const timeLeft = due - now;
              const fraction = timeLeft / (due - Date.parse(loan.createdAt));
              const risk = timeLeft < 0 ? "Overdue" : fraction < .1 ? "Critical" : fraction < .25 ? "Warning" : "Safe";
              const canRepay = timeLeft >= 0 && units(data.cashBalance) > BigInt(0);
              const enteredRepayment = inputAmount(repayAmount);
              return (
                <article className="bank-loan" key={loan.id} aria-label={`${data.tiers[loan.tier].label} loan`}>
                  <div className="bank-loan-title">
                    <h3>{data.tiers[loan.tier].label} loan</h3>
                    <span className="bank-badge" data-tone={risk}>{risk}</span>
                  </div>
                  <dl className="bank-values">
                    <div><dt>Principal</dt><dd>{bankMoney(loan.principal)}</dd></div>
                    <div><dt>Accrued interest</dt><dd>{bankMoney(loan.accruedInterest)}</dd></div>
                    <div><dt>Owed now</dt><dd>{bankMoney(loan.totalDue)}</dd></div>
                    <div><dt>Time left</dt><dd><time dateTime={loan.dueAt} title={dueDate.format(due)}>{countdown(timeLeft)}</time></dd></div>
                  </dl>
                  <div className="bank-actions">
                    <button className="dashboard-button" type="button" disabled={busy || !canRepay} aria-expanded={repayId === loan.id}
                      onClick={() => { setRepayAmount(""); setRepayId(repayId === loan.id ? undefined : loan.id); }}>Repay</button>
                    <button className="dashboard-button" type="button" disabled={busy || !canRepay}
                      onClick={() => void submitRepayment(loan.id, "max")}>{units(data.cashBalance) >= units(loan.totalDue) ? "Pay off" : "Repay max"}</button>
                  </div>
                  {repayId === loan.id && (
                    <form className="bank-repay" onSubmit={(event) => {
                      event.preventDefault();
                      if (enteredRepayment && canRepay) void submitRepayment(loan.id, enteredRepayment);
                    }}>
                      <div className="bank-amount">
                        <label htmlFor={`repay-${loan.id}`}>Repayment in USD</label>
                        <input id={`repay-${loan.id}`} inputMode="decimal" maxLength={21} value={repayAmount}
                          onChange={(event) => setRepayAmount(event.target.value)} disabled={busy} required />
                      </div>
                      <button type="submit" className="dashboard-button bank-primary" disabled={busy || !enteredRepayment || !canRepay}>Confirm repayment</button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {data && (
        <section className="dashboard-panel" aria-labelledby="bank-history-heading">
          <div className="dashboard-section-title"><h2 id="bank-history-heading">Loan history</h2></div>
          {data.history.length ? (
            <div className="dashboard-table-wrap">
              <table className="dashboard-table" aria-labelledby="bank-history-heading">
                <thead><tr><th scope="col">Tier</th><th scope="col">Borrowed</th><th scope="col">Closed</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {data.history.map((loan) => (
                    <tr key={loan.id}>
                      <th scope="row">{data.tiers[loan.tier].label}</th>
                      <td>{bankMoney(loan.originalPrincipal)}</td>
                      <td>{dueDate.format(Date.parse(loan.repaidAt ?? loan.liquidatedAt ?? loan.dueAt))}</td>
                      <td><span className="bank-badge" data-tone={loan.status}>{loan.status === "REPAID" ? "Repaid" : "Liquidated"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="dashboard-empty">No closed loans.</p>}
        </section>
      )}
    </div>
  );
}
