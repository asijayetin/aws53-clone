import Link from "next/link";
import { ConsoleIcon, type ConsoleIconName } from "@/components/ui/ConsoleIcon";

interface NavigationItem {
  label: string;
  href: string;
  icon: ConsoleIconName;
}

const navigationGroups: Array<{ label: string; items: NavigationItem[] }> = [
  {
    label: "Route 53",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
      { label: "Hosted zones", href: "/hosted-zones", icon: "zones" },
      { label: "Traffic policies", href: "/traffic-policies", icon: "policies" },
      { label: "Health checks", href: "/health-checks", icon: "health" },
    ],
  },
  {
    label: "Resolver",
    items: [{ label: "Resolver", href: "/resolver", icon: "resolver" }],
  },
  {
    label: "Profiles",
    items: [{ label: "Profiles", href: "/profiles", icon: "profiles" }],
  },
];

export function Sidebar({ pathname, open, onNavigate }: { pathname: string; open: boolean; onNavigate: () => void }) {
  return (
    <>
      {open ? <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onNavigate} /> : null}
      <aside className={`console-sidebar${open ? " sidebar-open" : ""}`} aria-label="Route 53 navigation">
        <div className="sidebar-title">Amazon Route 53</div>
        <nav>
          {navigationGroups.map((group) => (
            <section className="nav-group" key={group.label} aria-label={group.label}>
              <h2>{group.label}</h2>
              {group.items.map((item) => {
                const active = pathname === item.href || (item.href !== "/hosted-zones" && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    className={`nav-link${active ? " nav-link-active" : ""}`}
                    href={item.href}
                    key={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    <ConsoleIcon name={item.icon} size={17} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </section>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="sidebar-region-dot" />
          <span>Global service</span>
        </div>
      </aside>
    </>
  );
}
