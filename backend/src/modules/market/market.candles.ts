const granularities = {
    "1m": "1min",
    "5m": "5min",
    "15m": "15min",
    "1h": "1h",
    "4h": "4h",
    "1d": "1Dutc",
} as const;

export type CandleInterval = keyof typeof granularities;

type Candle = {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
};

type CandleSnapshot = {
    symbol: string;
    pair: string;
    quote: "USDT";
    interval: CandleInterval;
    candles: Candle[];
};

const cache = new Map<string, { expires: number; data: CandleSnapshot }>();
const pending = new Map<string, Promise<CandleSnapshot>>();

export function isCandleInterval(value: unknown): value is CandleInterval {
    return typeof value === "string" && Object.hasOwn(granularities, value);
}

function readCandles(data: unknown): Candle[] {
    if (!Array.isArray(data)) throw new Error("Invalid chart payload");

    const candles = new Map<number, Candle>();
    for (const row of data) {
        if (!Array.isArray(row) || row.length < 6 || row.slice(0, 6).some((value) =>
            typeof value !== "string" || value.trim() === "")) throw new Error("Invalid chart candle");

        const [timestamp, open, high, low, close, volume] = row.slice(0, 6).map(Number);
        if (!Number.isSafeInteger(timestamp) || timestamp <= 0 || timestamp % 1000 !== 0 ||
            ![open, high, low, close, volume].every(Number.isFinite) ||
            low <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || volume < 0) {
            throw new Error("Invalid chart candle");
        }
        const time = timestamp / 1000;
        candles.set(time, { time, open, high, low, close, volume });
    }
    return [...candles.values()].sort((a, b) => a.time - b.time);
}

async function loadCandles(symbol: string, interval: CandleInterval): Promise<CandleSnapshot> {
    const pair = symbol + "USDT";
    const query = new URLSearchParams({ symbol: pair, granularity: granularities[interval], limit: "240" });
    const response = await fetch(`https://api.bitget.com/api/v2/spot/market/candles?${query}`, {
        signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Chart provider returned HTTP ${response.status}`);
    const payload = await response.json();
    if (payload?.code !== "00000") throw new Error("Chart provider could not load candles");
    return { symbol, pair, quote: "USDT", interval, candles: readCandles(payload.data) };
}

export function getCandles(symbol: string, interval: CandleInterval): Promise<CandleSnapshot> {
    const key = `${symbol}:${interval}`;
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) return Promise.resolve(cached.data);
    const loading = pending.get(key);
    if (loading) return loading;

    const next = loadCandles(symbol, interval).then((data) => {
        if (cache.size >= 128 && !cache.has(key)) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(key, { data, expires: Date.now() + 5000 });
        return data;
    }).finally(() => pending.delete(key));
    pending.set(key, next);
    return next;
}
