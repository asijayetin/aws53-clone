"use client";

import Link from "next/link";
import { useState } from "react";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

interface NavigationItem {
  label: string;
  href: string;
  badge?: string;
}

interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

const topLevelItems: NavigationItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Hosted zones", href: "/hosted-zones" },
  { label: "Health checks", href: "/health-checks" },
  { label: "Profiles", href: "/profiles", badge: "New" },
];

const navigationGroups: NavigationGroup[] = [
  {
    label: "IP-based routing",
    items: [{ label: "CIDR collections", href: "/ip-based-routing/cidr-collections" }],
  },
  {
    label: "Traffic flow",
    items: [
      { label: "Traffic policies", href: "/traffic-policies" },
      { label: "Policy records", href: "/traffic-policies/policy-records" },
    ],
  },
  {
    label: "Domains",
    items: [
      { label: "Registered domains", href: "/domains/registered" },
      { label: "Requests", href: "/domains/requests" },
    ],
  },
  {
    label: "Resolver",
    items: [
      { label: "VPCs", href: "/resolver/vpcs" },
      { label: "Inbound endpoints", href: "/resolver/inbound-endpoints" },
      { label: "Outbound endpoints", href: "/resolver/outbound-endpoints" },
      { label: "Rules", href: "/resolver/rules" },
      { label: "Query logging", href: "/resolver/query-logging" },
      { label: "Outposts", href: "/resolver/outposts" },
    ],
  },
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
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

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

          {navigationGroups.map((group) => {
            const collapsed = collapsedGroups[group.label] ?? false;
            const expanded = !collapsed;
            const groupId = `nav-group-${group.label.toLowerCase().replaceAll(" ", "-")}`;
            return (
              <section className="nav-group" key={group.label}>
                <button
                  className="nav-group-toggle"
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={groupId}
                  onClick={() => setCollapsedGroups((current) => ({ ...current, [group.label]: !collapsed }))}
                >
                  <span className={`nav-group-triangle${expanded ? " expanded" : ""}`} aria-hidden="true">▶</span>
                  <span>{group.label}</span>
                </button>
                {expanded ? (
                  <div id={groupId} className="nav-group-items">
                    {group.items.map((item) => {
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
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </nav>

        <div className="sidebar-external-section">
          <Link
            className={`sidebar-external-link${pathname.startsWith("/dns-firewall") ? " nav-link-active" : ""}`}
            href="/dns-firewall/rule-groups"
            onClick={onNavigate}
          >
            <span>DNS Firewall</span>
            <ConsoleIcon name="external" size={13} />
          </Link>
        </div>
      </aside>
    </>
  );
}
