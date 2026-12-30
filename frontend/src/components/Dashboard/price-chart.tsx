import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Maximize2, Minimize2, Minus, Plus, Radio, RotateCcw } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { intervals, useChartFeed, type ChartAsset, type ChartInterval } from "./chart-feed";
import { percent } from "./dashboard-data";
import { PricePlot, type PlotControls, type PlotStyle } from "./price-plot";

const styles: { id: PlotStyle; label: string }[] = [
  { id: "candles", label: "Candles" },
  { id: "bars", label: "OHLC bars" },
  { id: "line", label: "Line" },
  { id: "area", label: "Area" },
];
const candleClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
});
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const timestamp = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });

type PriceChartProps = {
  assets: ChartAsset[];
  symbol: string;
  loading: boolean;
  onSelect: (symbol: string) => void;
  onBuy: (symbol: string) => void;
  dark: boolean;
};

export function PriceChart({ assets, symbol, loading, onSelect, onBuy, dark }: PriceChartProps) {
  const [interval, setInterval] = useState<ChartInterval>("1h");
  const [style, setStyle] = useState<PlotStyle>("candles");
  const [volume, setVolume] = useState(true);
  const [average, setAverage] = useState(false);
  const [log, setLog] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [cursor, setCursor] = useState<{ key: string; time: number }>();
  const plot = useRef<PlotControls>(null);
  const feed = useChartFeed(symbol, interval, retry);
  const hover = useCallback((time: number | undefined) => {
    setCursor(time === undefined ? undefined : { key: feed.key, time });
  }, [feed.key]);
  const asset = assets.find((item) => item.symbol === symbol);
  const latest = feed.candles.at(-1);
  const selected = (cursor?.key === feed.key && feed.candles.find((candle) => candle.time === cursor.time)) || latest;
  const price = latest?.close ?? 1;
  const precision = price < 1 ? Math.min(12, Math.ceil(-Math.log10(price)) + 3) : 2;
  const formatPrice = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: precision });
  const change = latest ? (latest.close - latest.open) / latest.open : 0;
  const Direction = change < 0 ? ArrowDownRight : ArrowUpRight;
  const direction = change < 0 ? "loss" : change > 0 ? "gain" : "";
  const status = feed.status === "live" ? "Live" : feed.status === "polling" ? "Polling · 15s" : "Connecting";

  return (
    <section className="dashboard-panel price-chart" id="price-chart" aria-labelledby="price-chart-heading">
      <div className="chart-heading">
        <div>
          <h2 id="price-chart-heading">Price chart</h2>
          <div className="chart-pair">
            {asset ? <><strong>{asset.name}</strong><span>{symbol} / USDT</span></> : <span>Choose a cryptocurrency</span>}
            {symbol && <span className={`chart-feed ${feed.status}`} role="status"><i /> {status}</span>}
          </div>
        </div>
        <div className="chart-heading-actions">
          <select aria-label="Chart cryptocurrency" value={symbol} disabled={!assets.length}
            onChange={(event) => onSelect(event.target.value)}>
            {!assets.length && <option value="">No assets available</option>}
            {assets.map(({ symbol, name }) => <option key={symbol} value={symbol}>{name} ({symbol})</option>)}
          </select>
          {symbol && <Link className="dashboard-button chart-buy" href="/wallet#trade" onClick={() => onBuy(symbol)}>
            Buy {symbol} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>}
        </div>
      </div>
      {symbol && (
        <>
          <div className="chart-quote">
            <strong>{latest ? formatPrice.format(latest.close) : "—"}</strong>
            <span>USDT</span>
            {latest && <span className={`chart-change ${direction}`}>
              {change !== 0 && <Direction size={16} aria-hidden="true" />} {percent.format(change)} this candle
            </span>}
            {feed.checkedAt && <small>Updated {timestamp.format(feed.checkedAt)}</small>}
          </div>
          <div className="chart-toolbar">
            <div className="dashboard-filters" role="group" aria-label="Candle interval">
              {(Object.keys(intervals) as ChartInterval[]).map((value) => (
                <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)}>{value}</button>
              ))}
            </div>
            <label className="chart-style">Style
              <select value={style} onChange={(event) => setStyle(event.target.value as PlotStyle)}>
                {styles.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <div className="chart-tools" role="group" aria-label="Chart overlays and scale">
              <button type="button" className="dashboard-button" aria-pressed={volume} onClick={() => setVolume(!volume)}>Volume</button>
              <button type="button" className="dashboard-button" aria-pressed={average} onClick={() => setAverage(!average)}
                title="20-candle simple moving average">SMA 20</button>
              <button type="button" className="dashboard-button" aria-pressed={log} onClick={() => setLog(!log)}
                title="Logarithmic price scale">Log</button>
            </div>
            <div className="chart-tools chart-navigation" role="group" aria-label="Chart navigation">
              <button type="button" className="dashboard-button" aria-label="Zoom in" title="Zoom in" disabled={!latest}
                onClick={() => plot.current?.zoom(.72)}><Plus size={16} aria-hidden="true" /></button>
              <button type="button" className="dashboard-button" aria-label="Zoom out" title="Zoom out" disabled={!latest}
                onClick={() => plot.current?.zoom(1.4)}><Minus size={16} aria-hidden="true" /></button>
              <button type="button" className="dashboard-button" aria-label="Fit all candles" title="Fit all candles" disabled={!latest}
                onClick={() => plot.current?.fit()}><RotateCcw size={15} aria-hidden="true" /></button>
              <button type="button" className="dashboard-button" aria-label="Jump to latest candle" title="Jump to latest candle" disabled={!latest}
                onClick={() => { setCursor(undefined); plot.current?.latest(); }}><Radio size={16} aria-hidden="true" /></button>
              <button type="button" className="dashboard-button" aria-label={expanded ? "Collapse chart" : "Expand chart"}
                title={expanded ? "Collapse chart" : "Expand chart"} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
          {selected && <div className="chart-readout">
            <span>{candleClock.format(selected.time * 1000)} UTC</span>
            <dl aria-label="Selected candle prices in USDT">
              <div><dt>Open</dt><dd>{formatPrice.format(selected.open)}</dd></div>
              <div><dt>High</dt><dd>{formatPrice.format(selected.high)}</dd></div>
              <div><dt>Low</dt><dd>{formatPrice.format(selected.low)}</dd></div>
              <div><dt>Close</dt><dd>{formatPrice.format(selected.close)}</dd></div>
              {volume && <div><dt>Vol</dt><dd>{compact.format(selected.volume)} {symbol}</dd></div>}
            </dl>
          </div>}
          <div className={`chart-frame${expanded ? " expanded" : ""}`}>
            <PricePlot key={feed.key} ref={plot} candles={feed.candles} style={style} dark={dark}
              volume={volume} average={average} precision={precision} log={log} onHover={hover} />
            {!latest && <p className="chart-overlay" role="status">
              {feed.error || (feed.status === "polling" ? "Waiting for candle data…" : "Loading candles…")}
            </p>}
          </div>
          {feed.error && <div className="chart-alert">
            {latest && <p role="status">{feed.error}</p>}
            <button className="dashboard-button" type="button" onClick={() => setRetry((value) => value + 1)}>Reconnect now</button>
          </div>}
        </>
      )}
      {!symbol && <p className="dashboard-empty">{loading ? "Loading chart assets…" : "Chart assets are currently unavailable."}</p>}
      <div className="chart-footer">
        <span><a href="https://www.bitget.com/docs/classic/websocket/spot/public/Candlesticks-Channel" target="_blank" rel="noreferrer">Bitget Spot</a>
          {" · "}USDT charts. Practice orders use CopiumX’s USD quote.</span>
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts™ © 2025 TradingView, Inc.</a>
      </div>
    </section>
  );
}
