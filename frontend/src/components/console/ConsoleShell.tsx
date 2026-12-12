"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "./AppHeader";
import { Breadcrumbs } from "./Breadcrumbs";
import { Sidebar } from "./Sidebar";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getSession } from "@/lib/api/auth";

export function ConsoleShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [authState, setAuthState] = useState<"checking" | "authenticated" | "unavailable">("checking");

  useEffect(() => {
    let active = true;
    getSession().then((session) => {
      if (!active) return;
      if (session.authenticated) setAuthState("authenticated");
      else router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }).catch(() => { if (active) setAuthState("unavailable"); });
    return () => { active = false; };
  }, [pathname, router]);

  function toggleNavigation() {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setMobileSidebarOpen((open) => !open);
    } else {
      setDesktopSidebarCollapsed((collapsed) => !collapsed);
    }
  }

  return (
    <ToastProvider>
      {authState !== "authenticated" ? (
        <main className="auth-gate" role="status">
          <strong>{authState === "unavailable" ? "Backend connection unavailable" : "Checking your session…"}</strong>
          <p>{authState === "unavailable" ? "Start the FastAPI service, then reload this page." : "Connecting to the Route 53 console."}</p>
          {authState === "unavailable" ? <button className="secondary-button" onClick={() => { setAuthState("checking"); void getSession().then((session) => session.authenticated ? setAuthState("authenticated") : router.replace("/login" )).catch(() => setAuthState("unavailable")); }}>Retry</button> : null}
        </main>
      ) : <div className="console-app">
        <AppHeader onMenuClick={toggleNavigation} />
        <div className={`console-body${desktopSidebarCollapsed ? " sidebar-collapsed" : ""}`}>
          <Sidebar pathname={pathname} open={mobileSidebarOpen} onNavigate={() => setMobileSidebarOpen(false)} />
          <main className="console-main">
            <Breadcrumbs pathname={pathname} />
            <div className="console-content">{children}</div>
          </main>
        </div>
        <footer className="console-footer"><span>AWS Route 53 Clone · Local development</span><span>Route 53 · Global service</span></footer>
      </div>}
    </ToastProvider>
  );
}
