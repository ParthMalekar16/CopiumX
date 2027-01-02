import BankPage from "../../components/pages/BankPage";
import { RequireSession } from "../../layouts/AuthGate";

export default function Page() {
  return <RequireSession><BankPage /></RequireSession>;
}
