import { ArrowDownUp } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { ApiError, apiJson, jsonPost } from "../../lib/api";
import { readTradeReceipt, type TradeSide } from "./account-data";
import { money, quantity, type MarketPrice, type Portfolio } from "./dashboard-data";
import { quoteTrade, type BuyMode } from "./trade-amount";

type TradeSelection = { symbol: string; side: TradeSide };
type Order = TradeSelection & { quantity: string; idempotencyKey: string };

type TradePanelProps = {
  assets: MarketPrice[];
  holdings?: Portfolio["holdings"];
  cash?: string;
  currency: string;
  selection: TradeSelection | null;
  onSelection: (selection: TradeSelection) => void;
  onComplete: () => void;
  onSessionExpired: () => void;
};

export function TradePanel({ assets, holdings, cash, currency, selection, onSelection, onComplete, onSessionExpired }: TradePanelProps) {
  const [units, setUnits] = useState("");
  const [amount, setAmount] = useState("");
  const [buyMode, setBuyMode] = useState<BuyMode>("quantity");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<Order>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);

  const options = new Map((holdings ?? []).map((asset) => [asset.symbol, asset.name]));
  for (const asset of assets) options.set(asset.symbol, asset.name);
  const symbol = (retry?.symbol ?? selection?.symbol) || options.keys().next().value || "";
  const side = retry?.side ?? selection?.side ?? "BUY";
  const quote = assets.find((asset) => asset.symbol === symbol)?.price;
  const held = holdings?.find((holding) => holding.symbol === symbol)?.quantity;
  const mode = side === "BUY" ? buyMode : "quantity";
  const byAmount = mode === "amount";
  const draft = byAmount ? amount : units;
  const estimate = quoteTrade(draft, mode, quote, side === "BUY" ? cash : undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !symbol) return;
    if (!retry && (estimate.error || !estimate.quantity)) {
      setError(estimate.error ?? "Enter a valid order size.");
      return;
    }
    const orderQuantity = retry?.quantity ?? estimate.quantity;
    if (!orderQuantity) return;
    const order = retry ?? { symbol, side, quantity: orderQuantity, idempotencyKey: crypto.randomUUID() };
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const receipt = readTradeReceipt(await apiJson("/api/v1/trades", jsonPost(order)));
      const action = receipt.side === "BUY" ? "Bought" : "Sold";
      const pnl = receipt.realizedPnl !== null ? ` Realized P&L ${money(receipt.realizedPnl, currency)}.` : "";
      setNotice(`${action} ${quantity.format(Number(receipt.quantity))} ${receipt.symbol} for ${money(receipt.total, currency, true)}.${pnl}`);
      setRetry(undefined);
      setUnits("");
      setAmount("");
      onComplete();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        onSessionExpired();
      } else if (failure instanceof ApiError && failure.status === 409) {
        setRetry(undefined);
        setUnits("");
        setAmount("");
        setNotice("This order was already processed. Trade history and balances are refreshing.");
        onComplete();
      } else if (failure instanceof ApiError && failure.status === 400) {
        setRetry(undefined);
        setError(failure.message);
      } else {
        setRetry(order);
        setError("We couldn’t confirm the order. Retry this same order to avoid submitting it twice.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const fieldsDisabled = busy || Boolean(retry);

  return (
    <section className="dashboard-panel dashboard-trade" id="trade" aria-labelledby="trade-heading">
      <div className="dashboard-section-title">
        <div><h2 id="trade-heading">Make another bad financial decision</h2><p>Trade with virtual funds.</p></div>
        <ArrowDownUp size={23} aria-hidden="true" />
      </div>
      <form className="dashboard-trade-form" onSubmit={submit} noValidate>
        <div className="dashboard-filters dashboard-trade-side" role="group" aria-label="Order side">
          <button type="button" aria-pressed={side === "BUY"} disabled={fieldsDisabled} onClick={() => onSelection({ symbol, side: "BUY" })}>Buy</button>
          <button type="button" aria-pressed={side === "SELL"} disabled={fieldsDisabled} onClick={() => onSelection({ symbol, side: "SELL" })}>Sell</button>
        </div>
        {side === "BUY" && (
          <div className="dashboard-filters dashboard-trade-side" role="group" aria-label="Buy by">
            <button type="button" aria-pressed={byAmount} disabled={fieldsDisabled}
              onClick={() => { setBuyMode("amount"); setError(""); }}>USD amount</button>
            <button type="button" aria-pressed={!byAmount} disabled={fieldsDisabled}
              onClick={() => { setBuyMode("quantity"); setError(""); }}>Coin quantity</button>
          </div>
        )}
        <div className="dashboard-trade-fields">
          <label>Asset
            <select value={symbol} disabled={fieldsDisabled || options.size === 0}
              onChange={(event) => onSelection({ symbol: event.target.value, side })}>
              {!options.has(symbol) && <option value={symbol}>{symbol || "No assets available"}</option>}
              {[...options].map(([ticker, name]) => <option key={ticker} value={ticker}>{name} ({ticker})</option>)}
            </select>
          </label>
          <label>{byAmount ? "Amount in USD" : "Quantity"}
            <span className="dashboard-trade-input">
              {byAmount && <span aria-hidden="true">$</span>}
              <input value={draft} onChange={(event) => {
                if (byAmount) setAmount(event.target.value);
                else setUnits(event.target.value);
                setError("");
              }} inputMode="decimal" placeholder={byAmount ? "0.00" : "0.000000"} maxLength={byAmount ? 21 : 31}
                disabled={fieldsDisabled} />
              {!byAmount && symbol && <span aria-hidden="true">{symbol}</span>}
            </span>
          </label>
        </div>
        <dl className="dashboard-trade-details">
          <div><dt>{side === "BUY" ? "Available cash" : "Available to sell"}</dt><dd>
            {side === "BUY" ? (cash === undefined ? "—" : money(cash, currency))
              : holdings && symbol ? `${quantity.format(Number(held ?? 0))} ${symbol}` : "—"}
          </dd></div>
          <div><dt>{byAmount ? "Estimated quantity received" : side === "BUY" ? "Estimated cost" : "Estimated proceeds"}</dt>
            <dd>{byAmount
              ? (estimate.quantity ? `≈ ${estimate.quantity} ${symbol}` : "—")
              : (estimate.cost ? money(estimate.cost, "USD", true) : "—")}</dd></div>
        </dl>
        <p className="dashboard-trade-caption">{byAmount
          ? "The USD amount sets the estimated order size. Your final cost may change with the execution price."
          : "The server uses the market price at execution."}</p>
        {error && <p className="dashboard-notice" role="alert">{error}</p>}
        {notice && <p className="dashboard-trade-success" role="status">{notice}</p>}
        <button type="submit" className="dashboard-button dashboard-order" disabled={busy || !symbol}>
          {busy ? "Submitting…" : retry ? "Retry order" : side === "BUY" ? "Lock in future losses" : "Place sell order"}
        </button>
      </form>
    </section>
  );
}
