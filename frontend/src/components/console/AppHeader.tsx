"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchHealthStatus } from "@/lib/api/health";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";
import { getSession, logout } from "@/lib/api/auth";
import { useRouter } from "next/navigation";
import { useTheme } from "./ThemeProvider";

type ApiState = "checking" | "connected" | "unavailable";
const consoleLinks = [
  { label: "Route 53 dashboard", href: "/dashboard" },
  { label: "Hosted zones", href: "/hosted-zones" },
  { label: "Health checks", href: "/health-checks" },
  { label: "Traffic policies", href: "/traffic-policies" },
  { label: "Resolver", href: "/resolver" },
  { label: "Profiles", href: "/profiles" },
];

export function AppHeader({ onMenuClick, onHelpClick }: { onMenuClick: () => void; onHelpClick: () => void }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [username, setUsername] = useState("demo");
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
    getSession().then((session) => { if (active && session.username) setUsername(session.username); }).catch(() => undefined);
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
        <span className="aws-header-logo">aws<span className="aws-header-smile" /></span>
      </Link>
      <button className="services-trigger" type="button" onClick={onMenuClick}><span aria-hidden="true">▦</span> Services</button>
      <div className="global-search-wrap">
        <label className="global-search"><ConsoleIcon name="search" size={15} /><input aria-label="Search Route 53 console" placeholder="Search for services, features, and more" value={serviceSearch} onFocus={() => setSearchOpen(true)} onChange={(event) => { setServiceSearch(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); if (event.key === "Enter" && searchResults[0]) { router.push(searchResults[0].href); setSearchOpen(false); setServiceSearch(""); } }} /></label>
        {searchOpen && searchResults.length > 0 ? <div className="global-search-results" role="listbox" aria-label="Console pages">{searchResults.map((item) => <Link href={item.href} key={item.href} role="option" onClick={() => { setSearchOpen(false); setServiceSearch(""); }}>{item.label}</Link>)}</div> : null}
      </div>
      <div className="header-spacer" />
      <button className="header-help-button" type="button" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={onHelpClick}>?</button>
      <span className="global-region">Global <span aria-hidden="true">▾</span></span>
      <div className="service-status" title={`API status: ${apiState}`} aria-live="polite">
        <span className={`status-dot status-${apiState}`} />
        <span>{apiState === "connected" ? "Connected" : apiState === "checking" ? "Connecting" : "API unavailable"}</span>
      </div>
      <div className="account-summary">
        <span className="account-avatar" aria-hidden="true">{username.slice(0, 1).toUpperCase()}</span>
        <span className="account-label"><strong>{username}</strong><small>Mock account</small></span>
        <button className="header-signout theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`} title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}>{theme === "light" ? "Dark mode" : "Light mode"}</button>
        <button className="header-signout" type="button" onClick={async () => { try { await logout(); } finally { router.replace("/login"); } }}>Sign out</button>
      </div>
    </header>
  );
}
