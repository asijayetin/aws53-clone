"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fetchHealthStatus } from "@/lib/api/health";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";
import { getSession, logout } from "@/lib/api/auth";
import { useRouter } from "next/navigation";
import { useTheme } from "./ThemeProvider";
import { useToast } from "@/components/ui/ToastProvider";

type ApiState = "checking" | "connected" | "unavailable";
type HeaderMenu = "services" | "notifications" | "help" | "settings" | "region" | "account" | null;

const consoleLinks = [
  { label: "Route 53 dashboard", href: "/dashboard", group: "Route 53" },
  { label: "Hosted zones", href: "/hosted-zones", group: "DNS management" },
  { label: "Create hosted zone", href: "/hosted-zones/new", group: "DNS management" },
  { label: "Health checks", href: "/health-checks", group: "Availability" },
  { label: "Traffic policies", href: "/traffic-policies", group: "Traffic flow" },
  { label: "Policy records", href: "/traffic-policies/policy-records", group: "Traffic flow" },
  { label: "CIDR collections", href: "/ip-based-routing/cidr-collections", group: "IP-based routing" },
  { label: "Registered domains", href: "/domains/registered", group: "Domains" },
  { label: "Resolver", href: "/resolver", group: "Resolver" },
  { label: "Profiles", href: "/profiles", group: "Route 53" },
];

export function AppHeader({ onMenuClick, onHelpClick }: { onMenuClick: () => void; onHelpClick: () => void }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { notify } = useToast();
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [username, setUsername] = useState("demo");
  const [serviceSearch, setServiceSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<HeaderMenu>(null);
  const [signingOut, setSigningOut] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const toggleMenu = (menu: HeaderMenu) => setOpenMenu((current) => (current === menu ? null : menu));

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setOpenMenu(null);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } catch {
      notify({ title: "Could not sign out", message: "The backend did not end the session. Check the connection and try again.", tone: "error" });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="console-header" ref={headerRef}>
      <button className="header-menu-button" type="button" aria-label="Toggle navigation" onClick={onMenuClick}>
        <ConsoleIcon name="menu" size={18} />
      </button>
      <Link className="console-brand" href="/dashboard" aria-label="AWS Route 53 home">
        <span className="aws-header-logo">aws<span className="aws-header-smile" /></span>
      </Link>

      <div className="header-dropdown-wrap">
        <button
          className="services-trigger"
          type="button"
          aria-expanded={openMenu === "services"}
          onClick={() => toggleMenu("services")}
        >
          <span className="services-trigger-grid" aria-hidden="true">
            <span /><span /><span /><span /><span /><span /><span /><span /><span />
          </span>
          <span>Services</span>
        </button>
        {openMenu === "services" ? (
          <div className="header-popover left-aligned" role="menu" aria-label="Services menu">
            <div className="header-popover-section">
              <p className="header-popover-title">Networking &amp; Content Delivery</p>
              <Link className="header-popover-item" href="/dashboard" onClick={() => setOpenMenu(null)}>
                <span>Route 53</span>
                <small className="muted-text">Global</small>
              </Link>
              <Link className="header-popover-item" href="/hosted-zones" onClick={() => setOpenMenu(null)}>
                <span>Hosted zones</span>
              </Link>
              <Link className="header-popover-item" href="/health-checks" onClick={() => setOpenMenu(null)}>
                <span>Health checks</span>
              </Link>
              <Link className="header-popover-item" href="/traffic-policies" onClick={() => setOpenMenu(null)}>
                <span>Traffic policies</span>
              </Link>
              <Link className="header-popover-item" href="/resolver" onClick={() => setOpenMenu(null)}>
                <span>Route 53 Resolver</span>
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      <button
        className="mobile-search-toggle"
        type="button"
        aria-label="Search Route 53 console"
        aria-expanded={mobileSearchOpen}
        onClick={() => {
          const nextOpen = !mobileSearchOpen;
          setMobileSearchOpen(nextOpen);
          setSearchOpen(false);
          if (nextOpen) requestAnimationFrame(() => searchInputRef.current?.focus());
        }}
      >
        <ConsoleIcon name="search" size={17} />
      </button>

      <div className={`global-search-wrap${mobileSearchOpen ? " mobile-search-open" : ""}`}>
        <label className="global-search">
          <ConsoleIcon name="search" size={14} />
          <input
            ref={searchInputRef}
            aria-label="Search Route 53 console"
            placeholder="Search"
            value={serviceSearch}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => {
              setServiceSearch(event.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearchOpen(false);
              if (event.key === "Enter" && searchResults[0]) {
                router.push(searchResults[0].href);
                setSearchOpen(false);
                setMobileSearchOpen(false);
                setServiceSearch("");
              }
            }}
          />
          <span className="global-search-shortcut" aria-hidden="true"></span>
        </label>
        {searchOpen && searchResults.length > 0 ? (
          <div className="global-search-results" role="listbox" aria-label="Console pages">
            {searchResults.map((item) => (
              <Link
                href={item.href}
                key={item.href}
                role="option"
                onClick={() => {
                  setSearchOpen(false);
                  setMobileSearchOpen(false);
                  setServiceSearch("");
                }}
              >
                <span>{item.label}</span>
                <small>{item.group}</small>
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="header-spacer" />

      <button
        className="mobile-theme-toggle"
        type="button"
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        aria-pressed={theme === "dark"}
        title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        onClick={toggleTheme}
      >
        <ConsoleIcon name={theme === "dark" ? "sun" : "moon"} size={17} />
      </button>

      <button
        className="header-icon-btn header-mobile-hide"
        type="button"
        aria-label="AWS CloudShell"
        title="CloudShell"
        onClick={() => notify({ title: "CloudShell unavailable", message: "CloudShell is not enabled in this local Route 53 clone.", tone: "info" })}
      >
        <ConsoleIcon name="terminal" size={16} />
      </button>

      <div className="header-dropdown-wrap header-mobile-hide">
        <button
          className="header-icon-btn"
          type="button"
          aria-label="Notifications"
          aria-expanded={openMenu === "notifications"}
          onClick={() => toggleMenu("notifications")}
        >
          <ConsoleIcon name="bell" size={16} />
        </button>
        {openMenu === "notifications" ? (
          <div className="header-popover" role="region" aria-label="Notifications">
            <div className="header-popover-section">
              <p className="header-popover-title">Service health</p>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span className={`status-dot status-${apiState}`} />
                <span>
                  {apiState === "connected"
                    ? "Route 53 API connected"
                    : apiState === "checking"
                      ? "Checking API status…"
                      : "Backend API unavailable"}
                </span>
              </div>
            </div>
            <div className="header-popover-section">
              <p className="header-popover-title">Alerts</p>
              <span className="muted-text">No open issues in this account.</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="header-dropdown-wrap header-mobile-hide">
        <button
          className="header-icon-btn"
          type="button"
          aria-label="Support and help"
          aria-expanded={openMenu === "help"}
          onClick={() => toggleMenu("help")}
        >
          <ConsoleIcon name="help" size={16} />
        </button>
        {openMenu === "help" ? (
          <div className="header-popover" role="menu" aria-label="Help menu">
            <button
              className="header-popover-item"
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onHelpClick();
              }}
            >
              <span>Keyboard shortcuts</span>
              <kbd>?</kbd>
            </button>
            <Link className="header-popover-item" href="/dashboard" onClick={() => setOpenMenu(null)}>
              <span>Route 53 overview</span>
            </Link>
          </div>
        ) : null}
      </div>

      <div className="header-dropdown-wrap header-mobile-hide">
        <button
          className="header-icon-btn"
          type="button"
          aria-label="Console settings"
          aria-expanded={openMenu === "settings"}
          onClick={() => toggleMenu("settings")}
        >
          <ConsoleIcon name="settings" size={16} />
        </button>
        {openMenu === "settings" ? (
          <div className="header-popover" role="menu" aria-label="Settings menu">
            <div className="header-popover-section">
              <p className="header-popover-title">Display preferences</p>
            </div>
            <button
              className="header-popover-item"
              type="button"
              onClick={() => {
                toggleTheme();
                setOpenMenu(null);
              }}
            >
              <span>Visual mode</span>
              <span className="muted-text">{theme === "light" ? "Light" : "Dark"}</span>
            </button>
          </div>
        ) : null}
      </div>

      <span className="header-icon-divider header-mobile-hide" aria-hidden="true" />

      <div className="header-dropdown-wrap header-mobile-hide">
        <button
          className="header-select-btn"
          type="button"
          aria-expanded={openMenu === "region"}
          onClick={() => toggleMenu("region")}
        >
          <span>Global</span>
          <span aria-hidden="true">▾</span>
        </button>
        {openMenu === "region" ? (
          <div className="header-popover" role="dialog" aria-label="Region information">
            <div className="header-popover-section">
              <p className="header-popover-title">Global service</p>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45 }}>
                Route 53 does not require region selection. DNS and hosted zones are managed globally.
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <span className="header-icon-divider header-mobile-hide" aria-hidden="true" />

      <div className="header-dropdown-wrap header-mobile-hide">
        <button
          className="header-select-btn"
          type="button"
          aria-expanded={openMenu === "account"}
          onClick={() => toggleMenu("account")}
        >
          <span className={`status-dot status-${apiState}`} title={`API: ${apiState}`} />
          <span>{username}</span>
          <span aria-hidden="true">▾</span>
        </button>
        {openMenu === "account" ? (
          <div className="header-popover" role="menu" aria-label="Account menu">
            <div className="header-popover-section">
              <p className="header-popover-title">Account</p>
              <div style={{ fontSize: 12 }}>
                <div><strong>{username}</strong> (Mock IAM user)</div>
                <div className="muted-text mono-text">Account ID: 1111-2222-3333</div>
              </div>
            </div>
            <div className="header-popover-section">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <span className={`status-dot status-${apiState}`} />
                <span>API: {apiState === "connected" ? "Connected" : apiState === "checking" ? "Connecting…" : "Unavailable"}</span>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <button className="header-signout-button" type="button" onClick={() => void handleSignOut()} disabled={signingOut}>
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </header>
  );
}
