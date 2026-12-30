import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Search, X } from "lucide-react";
import { useState } from "react";
import { clock, money, percent, type Market } from "./dashboard-data";

const filters = [
  { id: "all", label: "All assets" },
  { id: "gainers", label: "Gainers" },
  { id: "losers", label: "Losers" },
] as const;

type Filter = typeof filters[number]["id"];

const coinColors: Record<string, string> = {
  BTC: "#b75510", ETH: "#5059a8", SOL: "#7153a7", XRP: "#2b5e73",
  BNB: "#886104", DOGE: "#86602c", ADA: "#2859a4", AVAX: "#a63c4b",
  LINK: "#3157a0", TRX: "#a13349", BCH: "#357251", LTC: "#4f608c",
};

export function Asset({ name, symbol }: { name: string; symbol: string }) {
  return (
    <div className="dashboard-asset">
      <span className="dashboard-coin" aria-hidden="true" style={{ backgroundColor: coinColors[symbol] || "#574969" }}>
        {symbol === "BTC" ? "₿" : symbol === "ETH" ? "♦" : symbol.slice(0, 1)}
      </span>
      <div><strong>{name}</strong><small>{symbol}</small></div>
    </div>
  );
}

type MarketTableProps = {
  data?: Market;
  loading: boolean;
  error?: string;
  checkedAt?: Date;
  onTrade: (symbol: string) => void;
  onChart: (symbol: string) => void;
};

export function MarketTable({ data, loading, error, checkedAt, onTrade, onChart }: MarketTableProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("name");
  const query = search.trim().toLowerCase();
  const prices = (data?.prices ?? []).filter((coin) => {
    const matchesSearch = coin.name.toLowerCase().includes(query) || coin.symbol.toLowerCase().includes(query);
    const change = coin.priceChange24h ?? 0;
    return matchesSearch && (filter === "all" || (filter === "gainers" ? change > 0 : change < 0));
  }).sort((a, b) => {
    if (sort === "price-desc") return b.price - a.price;
    if (sort === "price-asc") return a.price - b.price;
    if (sort === "change") return (b.priceChange24h ?? -Infinity) - (a.priceChange24h ?? -Infinity) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });

  return (
    <section className="dashboard-panel" id="markets" aria-labelledby="markets-heading" aria-busy={loading}>
      <div className="dashboard-section-title">
        <div><h2 id="markets-heading">Crypto markets</h2><p>USD prices for every asset supported by CopiumX.</p></div>
        {checkedAt && data && <span className="dashboard-market-time">{error ? "Last checked" : "Updated"} {clock.format(checkedAt)}</span>}
      </div>
      {error && <p className="dashboard-notice" role="alert">{error}{data ? " Showing last available prices." : ""}</p>}
      <div className="dashboard-market-tools">
        <div className="dashboard-filters" role="group" aria-label="Filter market prices">
          {filters.map(({ id, label }) => (
            <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <div className="dashboard-market-inputs">
          <div className="dashboard-search">
            <Search size={17} aria-hidden="true" />
            <input aria-label="Search cryptocurrencies" placeholder="Search coins" value={search} onChange={(event) => setSearch(event.target.value)} />
            {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={16} aria-hidden="true" /></button>}
          </div>
          <select aria-label="Sort cryptocurrencies" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">Name A–Z</option>
            <option value="price-desc">Price: high to low</option>
            <option value="price-asc">Price: low to high</option>
            <option value="change">Top 24h change</option>
          </select>
        </div>
      </div>
      {prices.length > 0 ? (
        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead><tr><th scope="col">Asset</th><th scope="col">Price</th><th scope="col">24h change</th><th scope="col">Action</th></tr></thead>
            <tbody>
              {prices.map((coin) => {
                const change = coin.priceChange24h;
                const direction = change === null || change === 0 ? "" : change > 0 ? "gain" : "loss";
                return (
                  <tr key={coin.symbol}>
                    <th scope="row"><Asset symbol={coin.symbol} name={coin.name} /></th>
                    <td>{money(coin.price, "USD", true)}</td>
                    <td><span className={`dashboard-change ${direction}`}>
                      {direction === "gain" && <ArrowUpRight size={15} aria-hidden="true" />}
                      {direction === "loss" && <ArrowDownRight size={15} aria-hidden="true" />}
                      {change === null ? "—" : percent.format(change / 100)}
                    </span></td>
                    <td><div className="market-row-actions">
                      <Link className="dashboard-text-link" href="/charts" onClick={() => onChart(coin.symbol)}
                        aria-label={`Chart ${coin.symbol}`}>Chart</Link>
                      <Link className="dashboard-text-link" href="/wallet#trade" onClick={() => onTrade(coin.symbol)}
                        aria-label={`Trade ${coin.symbol}`}>Trade</Link>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="dashboard-empty">
        {data ? (data.totalAssets ? "No assets match your filters." : "No prices are available yet.") :
          loading ? "Loading market prices…" : "Market prices unavailable."}
      </p>}
      <p className="dashboard-results" role="status">
        {data ? `Showing ${prices.length} of ${data.totalAssets} ${data.totalAssets === 1 ? "asset" : "assets"}` : ""}
      </p>
    </section>
  );
}
