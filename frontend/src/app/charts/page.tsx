import ChartsPage from "../../components/pages/ChartsPage";
import { RequireSession } from "../../layouts/AuthGate";

export default function Page() {
  return (
    <RequireSession>
      <ChartsPage />
    </RequireSession>
  );
}
