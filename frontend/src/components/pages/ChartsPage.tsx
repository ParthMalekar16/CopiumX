"use client";

import { useDashboard } from "../../layouts/AppLayout";
import { PriceChart } from "../Dashboard/price-chart";

export default function ChartsPage() {
  const { chartAssets, visibleChartSymbol, catalog, market, dark, setChartSymbol, setSelection } = useDashboard();
  return (
    <>
        <PriceChart assets={chartAssets} symbol={visibleChartSymbol} loading={catalog.loading || market.loading} dark={dark}
          onSelect={setChartSymbol} onBuy={(symbol) => setSelection({ symbol, side: "BUY" })} />

    </>
  );
}
