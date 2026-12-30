"use client";

import { useDashboard } from "../../layouts/AppLayout";
import { AccountActivity } from "../Dashboard/account-activity";

export default function ActivityPage() {
  const { trades, ledger, currency, tradePage, setTradePage, refresh } = useDashboard();
  return (
    <>
        <AccountActivity trades={trades} ledger={ledger} currency={currency}
          page={tradePage} onPage={setTradePage} onRefresh={refresh} />
    </>
  );
}
