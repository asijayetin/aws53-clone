import Link from "next/link";
import { ConsoleIcon, type ConsoleIconName } from "@/components/ui/ConsoleIcon";

interface NavigationItem { label: string; href: string; icon: ConsoleIconName }
const navigationGroups: Array<{ label: string; items: NavigationItem[] }> = [
  { label: "Route 53", items: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Hosted zones", href: "/hosted-zones", icon: "zones" },
    { label: "Health checks", href: "/health-checks", icon: "health" },
  ] },
  { label: "IP-based routing", items: [
    { label: "CIDR collections", href: "/features/cidr-collections", icon: "policies" },
  ] },
  { label: "Traffic flow", items: [
    { label: "Traffic policies", href: "/traffic-policies", icon: "policies" },
    { label: "Policy records", href: "/features/policy-records", icon: "zones" },
  ] },
  { label: "Domains", items: [
    { label: "Registered domains", href: "/features/registered-domains", icon: "globe" },
    { label: "Pending requests", href: "/features/pending-requests", icon: "clock" },
  ] },
  { label: "Resolver", items: [
    { label: "VPCs", href: "/features/vpcs", icon: "resolver" },
    { label: "Inbound endpoints", href: "/features/inbound-endpoints", icon: "resolver" },
    { label: "Outbound endpoints", href: "/features/outbound-endpoints", icon: "resolver" },
    { label: "Rules", href: "/features/resolver-rules", icon: "policies" },
    { label: "Query logging", href: "/features/query-logging", icon: "search" },
  ] },
  { label: "DNS Firewall", items: [
    { label: "Rule groups", href: "/features/firewall-rule-groups", icon: "health" },
  ] },
  { label: "Profiles", items: [{ label: "Profiles", href: "/profiles", icon: "profiles" }] },
];

export function Sidebar({ pathname, open, onNavigate }: { pathname: string; open: boolean; onNavigate: () => void }) {
  return <>
    {open ? <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onNavigate} /> : null}
    <aside className={`console-sidebar${open ? " sidebar-open" : ""}`} aria-label="Route 53 navigation">
      <Link className="sidebar-title" href="/dashboard" onClick={onNavigate}>Amazon Route 53</Link>
      <nav>
        {navigationGroups.map((group) => <section className="nav-group" key={group.label} aria-label={group.label}>
          <h2>{group.label}</h2>
          {group.items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return <Link className={`nav-link${active ? " nav-link-active" : ""}`} href={item.href} key={item.href} aria-current={active ? "page" : undefined} onClick={onNavigate}>
              <ConsoleIcon name={item.icon} size={16} /><span>{item.label}</span>
            </Link>;
          })}
        </section>)}
      </nav>
      <div className="sidebar-footer"><span className="sidebar-region-dot" /><span>Global service</span></div>
    </aside>
  </>;
}
