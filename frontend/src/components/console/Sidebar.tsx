"use client";

import Link from "next/link";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

interface NavigationItem {
  label: string;
  href: string;
  badge?: string;
}

const topLevelItems: NavigationItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Hosted zones", href: "/hosted-zones" },
  { label: "Health checks", href: "/health-checks" },
  { label: "Traffic policies", href: "/traffic-policies" },
  { label: "Resolver", href: "/resolver" },
  { label: "Profiles", href: "/profiles", badge: "New" },
];

function isRouteActive(href: string, pathname: string) {
  if (href === "/traffic-policies") {
    return pathname === "/traffic-policies";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({
  pathname,
  open,
  onNavigate,
  onCollapse,
}: {
  pathname: string;
  open: boolean;
  onNavigate: () => void;
  onCollapse: () => void;
}) {
  return (
    <>
      {open ? <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onNavigate} /> : null}
      <aside className={`console-sidebar${open ? " sidebar-open" : ""}`} aria-label="Route 53 navigation">
        <div className="sidebar-header-row">
          <Link className="sidebar-title" href="/dashboard" onClick={onNavigate}>Route 53</Link>
          <button
            className="sidebar-collapse-btn"
            type="button"
            aria-label="Collapse navigation panel"
            title="Collapse navigation"
            onClick={onCollapse}
          >
            <ConsoleIcon name="chevronLeft" size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-top-links">
            {topLevelItems.map((item) => {
              const active = isRouteActive(item.href, pathname);
              return (
                <Link
                  className={`nav-link${active ? " nav-link-active" : ""}`}
                  href={item.href}
                  key={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                >
                  <span>{item.label}</span>
                  {item.badge ? <span className="nav-new-badge">{item.badge}</span> : null}
                </Link>
              );
            })}
          </div>

        </nav>
      </aside>
    </>
  );
}
