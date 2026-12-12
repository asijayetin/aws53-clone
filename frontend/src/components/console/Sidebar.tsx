"use client";

import Link from "next/link";
import { useState } from "react";
import { ConsoleIcon, type ConsoleIconName } from "@/components/ui/ConsoleIcon";

interface NavigationItem { label: string; href: string; icon: ConsoleIconName }
interface NavigationGroup { label: string; items: NavigationItem[] }

const navigationGroups: NavigationGroup[] = [
  { label: "Route 53", items: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Hosted zones", href: "/hosted-zones", icon: "zones" },
    { label: "Health checks", href: "/health-checks", icon: "health" },
    { label: "Traffic policies", href: "/traffic-policies", icon: "policies" },
    { label: "Resolver", href: "/resolver", icon: "resolver" },
    { label: "Profiles", href: "/profiles", icon: "profiles" },
  ] },
  { label: "IP-based routing", items: [
    { label: "CIDR collections", href: "/ip-based-routing/cidr-collections", icon: "routing" },
  ] },
  { label: "Traffic flow", items: [
    { label: "Policy records", href: "/traffic-policies/policy-records", icon: "policies" },
  ] },
  { label: "Domains", items: [
    { label: "Registered domains", href: "/domains/registered", icon: "domains" },
    { label: "Pending requests", href: "/domains/requests", icon: "domains" },
  ] },
  { label: "Resolver", items: [
    { label: "VPCs", href: "/resolver/vpcs", icon: "resolver" },
    { label: "Inbound endpoints", href: "/resolver/inbound-endpoints", icon: "endpoint" },
    { label: "Outbound endpoints", href: "/resolver/outbound-endpoints", icon: "endpoint" },
    { label: "Rules", href: "/resolver/rules", icon: "policies" },
    { label: "Query logging", href: "/resolver/query-logging", icon: "policies" },
  ] },
  { label: "DNS Firewall", items: [
    { label: "Rule groups", href: "/dns-firewall/rule-groups", icon: "shield" },
  ] },
];

function groupHasActiveRoute(group: NavigationGroup, pathname: string) {
  return group.items.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

export function Sidebar({ pathname, open, onNavigate }: { pathname: string; open: boolean; onNavigate: () => void }) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => Object.fromEntries(
    navigationGroups.map((group) => [group.label, group.label !== "Route 53" && !groupHasActiveRoute(group, pathname)]),
  ));
  return <>
    {open ? <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onNavigate} /> : null}
    <aside className={`console-sidebar${open ? " sidebar-open" : ""}`} aria-label="Route 53 navigation">
      <Link className="sidebar-title" href="/dashboard" onClick={onNavigate}>Route 53</Link>
      <nav>
        {navigationGroups.map((group) => {
          const collapsed = collapsedGroups[group.label] ?? false;
          const expanded = !collapsed;
          const activeGroup = groupHasActiveRoute(group, pathname);
          const groupId = `nav-group-${group.label.toLowerCase().replaceAll(" ", "-")}`;
          return <section className={`nav-group${activeGroup ? " nav-group-current" : ""}`} key={group.label}>
            <button className="nav-group-toggle" type="button" aria-expanded={expanded} aria-controls={groupId} onClick={() => setCollapsedGroups((current) => ({ ...current, [group.label]: !collapsed }))}>
              <span>{group.label}</span><span className={`nav-group-chevron${expanded ? " expanded" : ""}`} aria-hidden="true">›</span>
            </button>
            {expanded ? <div id={groupId} className="nav-group-items">{group.items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return <Link className={`nav-link${active ? " nav-link-active" : ""}`} href={item.href} key={item.href} aria-current={active ? "page" : undefined} onClick={onNavigate}>
                <ConsoleIcon name={item.icon} size={16} /><span>{item.label}</span>
              </Link>;
            })}</div> : null}
          </section>;
        })}
      </nav>
      <div className="sidebar-footer"><span className="sidebar-region-dot" /><span>Global service</span></div>
    </aside>
  </>;
}
