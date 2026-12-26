import type { ReactNode } from "react";
import { Sidebar } from "../Sidebar/sidebar";
import "./dashboard.css";

type DashboardProps = {
  dark: boolean;
  themeControl: ReactNode;
  busy: boolean;
  error: string;
  onLogout: () => void;
};

export default function Dashboard({ dark, themeControl, busy, error, onLogout }: DashboardProps) {
  return (
    <main className={dark ? "dashboard dark" : "dashboard"}>
      <Sidebar />
      <div className="dashboard-workspace">
        <div className="dashboard-actions">
          {error && <span role="alert">{error}</span>}
          {themeControl}
          <button type="button" className="logout" onClick={onLogout} disabled={busy}>
            {busy ? "Logging out…" : "Log out"}
          </button>
        </div>
      </div>
    </main>
  );
}
