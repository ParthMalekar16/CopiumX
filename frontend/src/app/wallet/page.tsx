import WalletPage from "../../components/pages/WalletPage";
import { RequireSession } from "../../layouts/AuthGate";

export default function Page() {
  return (
    <RequireSession>
      <WalletPage />
    </RequireSession>
  );
}
