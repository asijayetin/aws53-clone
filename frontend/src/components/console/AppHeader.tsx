"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchHealthStatus } from "@/lib/api/health";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";
import { logout } from "@/lib/api/auth";
import { useRouter } from "next/navigation";

type ApiState = "checking" | "connected" | "unavailable";

export function AppHeader({ onMenuClick }: { onMenuClick: () => void }) {
  const router = useRouter();
  const [apiState, setApiState] = useState<ApiState>("checking");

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
      <Link className="console-brand" href="/hosted-zones" aria-label="Route 53 home">
        <span className="console-brand-mark">53</span>
        <span>Route 53</span>
      </Link>
      <div className="header-divider" />
      <span className="service-name">Route 53</span>
      <div className="header-spacer" />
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
