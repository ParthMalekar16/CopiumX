"use client";

import { useDashboard } from "../../layouts/AppLayout";
import { MarketTable } from "../Dashboard/market-table";

export default function MarketsPage() {
  const { market, setChartSymbol, setSelection } = useDashboard();
  return (
    <>
        <MarketTable data={market.data} loading={market.loading} error={market.error} checkedAt={market.checkedAt}
          onChart={setChartSymbol} onTrade={(symbol) => setSelection({ symbol, side: "BUY" })} />

    </>
  );
}
