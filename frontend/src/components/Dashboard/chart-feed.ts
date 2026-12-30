import { useEffect, useState } from "react";
import { apiJson, isRecord } from "../../lib/api";

export const intervals = {
  "1m": "candle1m",
  "5m": "candle5m",
  "15m": "candle15m",
  "1h": "candle1H",
  "4h": "candle4H",
  "1d": "candle1Dutc",
} as const;

export type ChartInterval = keyof typeof intervals;
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type ChartAsset = { name: string; symbol: string };

export function readChartAssets(body: unknown): ChartAsset[] {
  if (!isRecord(body) || body.success !== true || !Array.isArray(body.assets)) {
    throw new Error("Could not load chart assets.");
  }
  return body.assets.map((asset: unknown) => {
    if (!isRecord(asset) || typeof asset.name !== "string" || typeof asset.symbol !== "string" ||
        !/^[A-Z0-9]{2,10}$/.test(asset.symbol)) throw new Error("The server returned an invalid chart asset.");
    return { name: asset.name, symbol: asset.symbol };
  });
}
type Feed = {
  key: string;
  candles: Candle[];
  status: "connecting" | "live" | "polling";
  checkedAt?: number;
  error?: string;
};

const limit = 360;
const socketUrl = "wss://ws.bitget.com/v2/ws/public";
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function validCandle(value: unknown): value is Candle {
  if (!isRecord(value)) return false;
  const { time, open, high, low, close, volume } = value;
  return number(time) && Number.isSafeInteger(time) && time > 0 &&
    number(open) && number(high) && number(low) && number(close) && number(volume) &&
    low > 0 && high >= Math.max(open, close) && low <= Math.min(open, close) && volume >= 0;
}

function socketCandle(row: unknown): Candle | undefined {
  if (!Array.isArray(row) || row.length < 6 ||
      row.slice(0, 6).some((value) => typeof value !== "string" || value.trim() === "")) return;
  const [timestamp, open, high, low, close, volume] = row.slice(0, 6).map(Number);
  const candle = { time: timestamp / 1000, open, high, low, close, volume };
  if (validCandle(candle)) return candle;
}

function mergeCandles(...sets: Candle[][]) {
  const byTime = new Map<number, Candle>();
  for (const set of sets) for (const candle of set) byTime.set(candle.time, candle);
  return [...byTime.values()].sort((a, b) => a.time - b.time).slice(-limit);
}

const initialFeed = (key: string): Feed => ({ key, candles: [], status: "connecting" });

export function useChartFeed(symbol: string, interval: ChartInterval, retry: number) {
  const key = `${symbol}:${interval}`;
  const [state, setState] = useState<Feed>(() => initialFeed(key));

  useEffect(() => {
    if (!symbol) return;

    const pair = symbol + "USDT";
    const channel = intervals[interval];
    const params = new URLSearchParams({ symbol, interval });
    let active = true;
    let ws: WebSocket | undefined;
    let reconnect: number | undefined;
    let request: AbortController | undefined;
    let delay = 1000;
    let received = 0;
    let lastPing = 0;
    let lastMessage = 0;
    let lastCandle = 0;
    let sequence = 0;
    const streamBuffer = new Map<number, { candle: Candle; sequence: number }>();

    function publish(update: (current: Feed) => Feed) {
      if (active) setState((previous) => update(previous.key === key ? previous : initialFeed(key)));
    }

    async function loadHistory() {
      if (request || !active) return;
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 11000);
      const started = sequence;
      try {
        const data = await apiJson(`/api/v1/market/candles?${params}`, { signal: controller.signal });
        if (!isRecord(data) || data.success !== true || data.symbol !== symbol || data.pair !== pair ||
            data.interval !== interval || data.quote !== "USDT" || !Array.isArray(data.candles) ||
            !data.candles.every(validCandle)) throw new Error("Unexpected candle response");
        const snapshot: Candle[] = data.candles;
        const latest = snapshot.reduce((time, candle) => Math.max(time, candle.time), 0);
        const newerTicks = [...streamBuffer.values()].filter((tick) => tick.sequence > started).map((tick) => tick.candle);
        const at = Date.now();
        publish((current) => ({
          ...current,
          candles: mergeCandles(snapshot, current.candles.filter((candle) => candle.time > latest), newerTicks),
          checkedAt: Math.max(current.checkedAt ?? 0, at),
          error: undefined,
        }));
      } catch {
        publish((current) => ({ ...current, error: "Chart history unavailable. Trying again automatically." }));
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
      }
    }

    function queueReconnect() {
      if (!active || reconnect !== undefined) return;
      publish((current) => ({ ...current, status: "polling" }));
      void loadHistory();
      reconnect = window.setTimeout(() => {
        reconnect = undefined;
        connect();
      }, delay);
      delay = Math.min(delay * 2, 30000);
    }

    function connect() {
      if (!active) return;
      let socket: WebSocket;
      try {
        socket = new WebSocket(socketUrl);
      } catch {
        queueReconnect();
        return;
      }
      ws = socket;
      lastMessage = Date.now();
      lastPing = lastMessage;
      socket.onopen = () => {
        if (!active) return;
        socket.send(JSON.stringify({ op: "subscribe", args: [{ instType: "SPOT", channel, instId: pair }] }));
        if (++received > 1) void loadHistory();
      };
      socket.onmessage = ({ data }) => {
        if (!active || typeof data !== "string") return;
        lastMessage = Date.now();
        if (data === "pong") return;
        let message: unknown;
        try { message = JSON.parse(data); } catch { return; }
        if (!isRecord(message)) return;
        if (message.event === "error") { socket.close(); return; }
        if (!isRecord(message.arg) || message.arg.instId !== pair || message.arg.channel !== channel ||
            !Array.isArray(message.data)) return;
        const candles = message.data.map(socketCandle).filter((candle): candle is Candle => candle !== undefined);
        if (!candles.length) return;
        for (const candle of candles) streamBuffer.set(candle.time, { candle, sequence: ++sequence });
        if (streamBuffer.size > limit) {
          const first = streamBuffer.keys().next().value;
          if (first !== undefined) streamBuffer.delete(first);
        }
        const at = Date.now();
        lastCandle = at;
        delay = 1000;
        publish((current) => ({ ...current, candles: mergeCandles(current.candles, candles), checkedAt: at, status: "live" }));
      };
      socket.onerror = () => { if (socket.readyState < WebSocket.CLOSING) socket.close(); };
      socket.onclose = queueReconnect;
    }

    void loadHistory();
    connect();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (ws?.readyState === WebSocket.CONNECTING && now - lastMessage > 10000) ws.close();
      if (ws?.readyState === WebSocket.OPEN) {
        if (now - lastMessage > 45000) ws.close();
        else if (now - lastPing >= 25000) {
          ws.send("ping");
          lastPing = now;
        }
      }
      if (now - lastCandle >= 15000) {
        publish((current) => current.status === "polling" ? current : { ...current, status: "polling" });
        void loadHistory();
      }
    }, 15000);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(reconnect);
      request?.abort();
      if (ws && ws.readyState < WebSocket.CLOSING) ws.close();
    };
  }, [interval, key, retry, symbol]);

  return state.key === key ? state : initialFeed(key);
}
