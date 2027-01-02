import LeaderboardPage from "../../components/pages/LeaderboardPage";
import { RequireSession } from "../../layouts/AuthGate";

export default function Page() {
  return (
    <RequireSession>
      <LeaderboardPage />
    </RequireSession>
  );
}
