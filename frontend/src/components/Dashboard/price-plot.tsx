import {
  AreaSeries, BarSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries,
  PriceScaleMode, createChart, type MouseEventParams, type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type { Candle } from "./chart-feed";

export type PlotStyle = "candles" | "bars" | "line" | "area";
export type PlotControls = { fit: () => void; latest: () => void; zoom: (factor: number) => void };

const up = "#1eab80";
const down = "#e76579";
const average = "#9674df";

function setUp(element: HTMLElement) {
  const chart = createChart(element, {
    autoSize: true,
    crosshair: { mode: CrosshairMode.Normal },
    handleScroll: { vertTouchDrag: false, horzTouchDrag: true },
    timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 4 },
  });
  const lineOptions = { color: "#e26841", lineWidth: 2 as const, crosshairMarkerRadius: 4 };
  const candles = chart.addSeries(CandlestickSeries, {
    upColor: up, downColor: down, borderVisible: false, wickUpColor: up, wickDownColor: down,
  });
  const bars = chart.addSeries(BarSeries, { upColor: up, downColor: down, visible: false });
  const line = chart.addSeries(LineSeries, { ...lineOptions, visible: false });
  const area = chart.addSeries(AreaSeries, {
    lineColor: lineOptions.color, lineWidth: lineOptions.lineWidth,
    topColor: "rgba(237, 111, 76, .35)", bottomColor: "rgba(237, 111, 76, .02)", visible: false,
  });
  const volume = chart.addSeries(HistogramSeries, {
    priceScaleId: "volume", priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false,
  });
  chart.priceScale("volume").applyOptions({ scaleMargins: { top: .82, bottom: 0 } });
  const sma = chart.addSeries(LineSeries, {
    color: average, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
    visible: false,
  });
  return { chart, candles, bars, line, area, volume, sma };
}

function movingAverage(candles: Candle[]) {
  let sum = 0;
  return candles.map((candle, index) => {
    sum += candle.close;
    if (index >= 20) sum -= candles[index - 20].close;
    const time = candle.time as UTCTimestamp;
    return index < 19 ? { time } : { time, value: sum / 20 };
  });
}

type PlotProps = {
  ref: Ref<PlotControls>;
  candles: Candle[];
  style: PlotStyle;
  dark: boolean;
  volume: boolean;
  average: boolean;
  log: boolean;
  precision: number;
  onHover: (time: number | undefined) => void;
};

export function PricePlot({ ref, candles, style, dark, volume, average, log, precision, onHover }: PlotProps) {
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<ReturnType<typeof setUp>>(null);
  const prior = useRef<Candle[]>([]);

  useImperativeHandle(ref, () => ({
    fit: () => plot.current?.chart.timeScale().fitContent(),
    latest: () => plot.current?.chart.timeScale().scrollToRealTime(),
    zoom: (factor) => {
      const scale = plot.current?.chart.timeScale();
      const range = scale?.getVisibleLogicalRange();
      if (!scale || !range) return;
      const middle = (range.from + range.to) / 2;
      const span = Math.max(5, (range.to - range.from) * factor / 2);
      scale.setVisibleLogicalRange({ from: middle - span, to: middle + span });
    },
  }), []);

  useEffect(() => {
    if (!host.current) return;
    const next = setUp(host.current);
    plot.current = next;
    const hover = ({ time }: MouseEventParams) => onHover(typeof time === "number" ? time : undefined);
    next.chart.subscribeCrosshairMove(hover);
    return () => {
      next.chart.unsubscribeCrosshairMove(hover);
      next.chart.remove();
      plot.current = null;
      prior.current = [];
    };
  }, [onHover]);

  useEffect(() => {
    const next = plot.current;
    if (!next) return;
    const grid = dark ? "#382e3b" : "#eee5dc";
    const text = dark ? "#cbbbc6" : "#746771";
    next.chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: dark ? "#211d25" : "#fffdfa" }, textColor: text },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal, borderColor: grid,
        scaleMargins: { top: .1, bottom: volume ? .24 : .1 } },
      timeScale: { borderColor: grid },
    });
    const priceFormat = { type: "price" as const, precision, minMove: 10 ** -precision };
    next.candles.applyOptions({ visible: style === "candles", priceFormat });
    next.bars.applyOptions({ visible: style === "bars", priceFormat });
    next.line.applyOptions({ visible: style === "line", priceFormat });
    next.area.applyOptions({ visible: style === "area", priceFormat });
    next.volume.applyOptions({ visible: volume });
    next.sma.applyOptions({ visible: average, priceFormat });
  }, [style, dark, volume, average, log, precision]);

  useEffect(() => {
    const next = plot.current;
    if (!next) return;
    const previous = prior.current;
    const points = candles.map((candle) => ({ ...candle, time: candle.time as UTCTimestamp }));
    const closes = points.map(({ time, close }) => ({ time, value: close }));
    const bars = points.map(({ time, volume, open, close }) => ({
      time, value: volume, color: close >= open ? "rgba(30, 171, 128, .4)" : "rgba(231, 101, 121, .4)",
    }));
    const sma = movingAverage(candles);
    const tailOnly = previous.length > 0 && candles.length >= previous.length &&
      previous[previous.length - 1].time === candles[previous.length - 1].time &&
      previous.slice(0, -1).every((candle, index) => candle === candles[index]);
    if (tailOnly) {
      for (let index = previous.length - 1; index < points.length; index++) {
        next.candles.update(points[index]);
        next.bars.update(points[index]);
        next.line.update(closes[index]);
        next.area.update(closes[index]);
        next.volume.update(bars[index]);
        next.sma.update(sma[index]);
      }
    } else {
      next.candles.setData(points);
      next.bars.setData(points);
      next.line.setData(closes);
      next.area.setData(closes);
      next.volume.setData(bars);
      next.sma.setData(sma);
    }
    if (points.length && (!previous.length || (previous.length <= 1 && points.length > 10))) {
      next.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, points.length - 82), to: points.length + 3 });
    }
    prior.current = candles;
  }, [candles]);

  return <div ref={host} className="chart-canvas" aria-hidden="true" />;
}
