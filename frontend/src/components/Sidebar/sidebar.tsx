"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes, type DashboardPath } from "../../layouts/routes";
import { money, type Portfolio } from "../Dashboard/dashboard-data";

export function DashboardNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="dashboard-navigation" aria-label="Dashboard navigation">
      {routes.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} onClick={onNavigate} aria-current={pathname === href ? "page" : undefined}>
          <Icon size={18} aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
}

export function Sidebar({ name, balance }: { name: string; balance?: Portfolio }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  const home: DashboardPath = "/";

  return (
    <aside className="dashboard-sidebar">
      <Link className="brand" href={home} style={{ position: "relative" }}>
        CopiumX
        <span
          style={{
            position: "absolute",
            left: 0,
            top: "100%",
            marginTop: "2px",
            fontSize: "0.7rem",
            fontWeight: 400,
            lineHeight: 1.2,
            letterSpacing: "normal",
            textTransform: "none",
            whiteSpace: "nowrap",
            opacity: 0.65,
            pointerEvents: "none",
          }}
        >
          Fake money. Real delusion.
        </span>
      </Link>
      <DashboardNavigation />
      {balance && (
        <section className="dashboard-sidebar-worth" aria-label="Net worth summary">
          <span>Net worth</span>
          <strong>{money(balance.netWorth, balance.currency)}</strong>
          <dl>
            <div><dt>Cash on hand</dt><dd>{money(balance.cashBalance, balance.currency)}</dd></div>
            <div><dt>Portfolio</dt><dd>{money(balance.holdingsValue, balance.currency)}</dd></div>
            <div><dt><Link href="/bank">Loan liability</Link></dt><dd>{money(balance.loanDebt, balance.currency)}</dd></div>
          </dl>
        </section>
      )}
      <div className="dashboard-profile">
        <span aria-hidden="true">{initials}</span><strong title={name}>{name}</strong>
      </div>
    </aside>
  );
}
