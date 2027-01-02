import ActivityPage from "../../components/pages/ActivityPage";
import { RequireSession } from "../../layouts/AuthGate";

export default function Page() {
  return (
    <RequireSession>
      <ActivityPage />
    </RequireSession>
  );
}
