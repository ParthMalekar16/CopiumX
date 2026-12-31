"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes, type DashboardPath } from "../../layouts/routes";

export function Sidebar({ name }: { name: string }) {
  const pathname = usePathname();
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
      <nav aria-label="Dashboard navigation">
        {routes.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
            <Icon size={18} aria-hidden="true" /> {label}
          </Link>
        ))}
      </nav>
      <div className="dashboard-profile">
        <span aria-hidden="true">{initials}</span><strong title={name}>{name}</strong>
      </div>
    </aside>
  );
}
