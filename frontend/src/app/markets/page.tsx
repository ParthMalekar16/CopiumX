import MarketsPage from "../../components/pages/MarketsPage";
import { RequireSession } from "../../layouts/AuthGate";

export default function Page() {
  return (
    <RequireSession>
      <MarketsPage />
    </RequireSession>
  );
}
