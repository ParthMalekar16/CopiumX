"use client";

import { useDashboard } from "../../layouts/AppLayout";
import { TradePanel } from "../Dashboard/trade-panel";
import { WalletPanel } from "../Dashboard/account-activity";

export default function WalletPage() {
  const { assets, balance, wallet, currency, selection, setSelection, tradeCompleted, onSessionExpired } = useDashboard();
  return (
    <>
        <div className="dashboard-account-grid">
          <TradePanel assets={assets} holdings={balance?.holdings}
            cash={wallet.data?.balance ?? balance?.cashBalance} currency={currency}
            selection={selection} onSelection={setSelection} onComplete={tradeCompleted} onSessionExpired={onSessionExpired} />
          <WalletPanel wallet={wallet} />
        </div>

    </>
  );
}
