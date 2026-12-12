"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchHealthStatus } from "@/lib/api/health";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";
import { logout } from "@/lib/api/auth";
import { useRouter } from "next/navigation";

type ApiState = "checking" | "connected" | "unavailable";
const consoleLinks = [
  { label: "Route 53 dashboard", href: "/dashboard" },
  { label: "Hosted zones", href: "/hosted-zones" },
  { label: "Health checks", href: "/health-checks" },
  { label: "CIDR collections", href: "/features/cidr-collections" },
  { label: "Traffic policies", href: "/traffic-policies" },
  { label: "Policy records", href: "/features/policy-records" },
  { label: "Registered domains", href: "/features/registered-domains" },
  { label: "Pending requests", href: "/features/pending-requests" },
  { label: "VPCs", href: "/features/vpcs" },
  { label: "Inbound endpoints", href: "/features/inbound-endpoints" },
  { label: "Outbound endpoints", href: "/features/outbound-endpoints" },
  { label: "Resolver rules", href: "/features/resolver-rules" },
  { label: "Query logging", href: "/features/query-logging" },
  { label: "DNS Firewall rule groups", href: "/features/firewall-rule-groups" },
  { label: "Resolver", href: "/resolver" },
  { label: "Profiles", href: "/profiles" },
];

export function AppHeader({ onMenuClick }: { onMenuClick: () => void }) {
  const router = useRouter();
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [serviceSearch, setServiceSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchResults = serviceSearch.trim()
    ? consoleLinks.filter((item) => item.label.toLowerCase().includes(serviceSearch.trim().toLowerCase()))
    : [];

  useEffect(() => {
    let active = true;
    const checkConnection = async () => {
      try {
        await fetchHealthStatus();
        if (active) setApiState("connected");
      } catch {
        if (active) setApiState("unavailable");
      }
    };
    void checkConnection();
    const interval = window.setInterval(checkConnection, 10_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  return (
    <header className="console-header">
      <button className="header-menu-button" type="button" aria-label="Toggle navigation" onClick={onMenuClick}>
        <ConsoleIcon name="menu" size={20} />
      </button>
      <Link className="console-brand" href="/dashboard" aria-label="Route 53 home">
        <span className="console-brand-mark">53</span>
        <span>Route 53</span>
      </Link>
      <div className="header-divider" />
      <span className="service-name">Route 53</span>
      <div className="global-search-wrap">
        <label className="global-search"><ConsoleIcon name="search" size={15} /><input aria-label="Search Route 53 console" placeholder="Search Route 53" value={serviceSearch} onFocus={() => setSearchOpen(true)} onChange={(event) => { setServiceSearch(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); if (event.key === "Enter" && searchResults[0]) { router.push(searchResults[0].href); setSearchOpen(false); setServiceSearch(""); } }} /></label>
        {searchOpen && searchResults.length > 0 ? <div className="global-search-results" role="listbox" aria-label="Console pages">{searchResults.map((item) => <Link href={item.href} key={item.href} role="option" onClick={() => { setSearchOpen(false); setServiceSearch(""); }}>{item.label}</Link>)}</div> : null}
      </div>
      <div className="header-spacer" />
      <span className="global-region">Global</span>
      <div className="service-status" title={`API status: ${apiState}`} aria-live="polite">
        <span className={`status-dot status-${apiState}`} />
        <span>{apiState === "connected" ? "Connected" : apiState === "checking" ? "Connecting" : "API unavailable"}</span>
      </div>
      <div className="account-summary">
        <span className="account-avatar" aria-hidden="true">M</span>
        <span className="account-label"><strong>Mock account</strong><small>Local development</small></span>
        <button className="header-signout" type="button" onClick={async () => { try { await logout(); } finally { router.replace("/login"); } }}>Sign out</button>
      </div>
    </header>
  );
}
