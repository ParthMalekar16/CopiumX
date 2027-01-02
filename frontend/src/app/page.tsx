import OverviewPage from "../components/pages/OverviewPage";
import { RequireSession } from "../layouts/AuthGate";

export default function Page() {
  return (
    <RequireSession>
      <OverviewPage />
    </RequireSession>
  );
}
