"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "./AppHeader";
import { Breadcrumbs } from "./Breadcrumbs";
import { Sidebar } from "./Sidebar";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getSession } from "@/lib/api/auth";
import { Modal } from "@/components/ui/Modal";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

export function ConsoleShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileSidebarState, setMobileSidebarState] = useState({ pathname, open: false });
  const mobileSidebarOpen = mobileSidebarState.pathname === pathname && mobileSidebarState.open;
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [authState, setAuthState] = useState<"checking" | "authenticated" | "unavailable">("checking");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const lastShortcut = useRef<{ key: string; time: number }>({ key: "", time: 0 });

  // Route changes invalidate the drawer's open state, including navigation
  // from search, keyboard shortcuts, and browser history.
  const setMobileSidebarOpen = useCallback((next: boolean | ((open: boolean) => boolean)) => {
    setMobileSidebarState((current) => {
      const currentOpen = current.pathname === pathname && current.open;
      return {
        pathname,
        open: typeof next === "function" ? next(currentOpen) : next,
      };
    });
  }, [pathname]);

  // Close the drawer when the user interacts elsewhere in the console. Keep
  // the navigation toggles exempt so their click can open or close the drawer.
  useEffect(() => {
    if (!mobileSidebarOpen) return;

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const rootOverflow = document.documentElement.style.overflow;
    const bodyStyles = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      width: document.body.style.width,
    };

    // Lock the document behind the mobile drawer, including iOS Safari where
    // overflow:hidden alone does not reliably stop touch scrolling.
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = `-${scrollX}px`;
    document.body.style.width = "100%";

    function closeOnOutsideInteraction(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest(".console-sidebar, .sidebar-backdrop, .header-menu-button, .subbar-nav-toggle, .subbar-icon-btn[aria-label='Toggle navigation panel']")) return;
      setMobileSidebarOpen(false);
    }

    function closeOnDesktopResize() {
      if (!window.matchMedia("(max-width: 960px)").matches) setMobileSidebarOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideInteraction);
    window.addEventListener("resize", closeOnDesktopResize);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideInteraction);
      window.removeEventListener("resize", closeOnDesktopResize);
      document.documentElement.style.overflow = rootOverflow;
      document.body.style.overflow = bodyStyles.overflow;
      document.body.style.position = bodyStyles.position;
      document.body.style.top = bodyStyles.top;
      document.body.style.left = bodyStyles.left;
      document.body.style.width = bodyStyles.width;
      window.scrollTo(scrollX, scrollY);
    };
  }, [mobileSidebarOpen, setMobileSidebarOpen]);

  useEffect(() => {
    let active = true;
    getSession()
      .then((session) => {
        if (!active) return;
        if (session.authenticated) setAuthState("authenticated");
        else router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      })
      .catch(() => {
        if (active) setAuthState("unavailable");
      });
    return () => {
      active = false;
    };
  }, [pathname, router]);

  useEffect(() => {
    if (authState !== "authenticated") return;
    function handleShortcut(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
        setShortcutsOpen(false);
        setInfoOpen(false);
        return;
      }
      if (event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[aria-label='Search Route 53 console']")?.focus();
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "/") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[aria-label='Search Route 53 console']")?.focus();
      } else if (event.key === "?") {
        setShortcutsOpen(true);
      } else if (event.key.toLowerCase() === "z" && lastShortcut.current.key === "g" && Date.now() - lastShortcut.current.time < 900) {
        router.push("/hosted-zones");
        lastShortcut.current = { key: "", time: 0 };
      } else {
        lastShortcut.current = event.key.toLowerCase() === "g" ? { key: "g", time: Date.now() } : { key: "", time: 0 };
      }
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [authState, router, setMobileSidebarOpen]);

  function toggleNavigation() {
    if (window.matchMedia("(max-width: 960px)").matches) {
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
          {authState === "unavailable" ? (
            <button
              className="secondary-button"
              onClick={() => {
                setAuthState("checking");
                void getSession()
                  .then((session) => (session.authenticated ? setAuthState("authenticated") : router.replace("/login")))
                  .catch(() => setAuthState("unavailable"));
              }}
            >
              Retry
            </button>
          ) : null}
        </main>
      ) : (
        <div className="console-app">
          <AppHeader onMenuClick={toggleNavigation} onHelpClick={() => setShortcutsOpen(true)} />
          <div className="console-subbar">
            <div className="subbar-left">
              <button
                className="subbar-nav-toggle"
                type="button"
                aria-label="Toggle Route 53 navigation"
                aria-expanded={desktopSidebarCollapsed ? false : true}
                onClick={toggleNavigation}
              >
                <ConsoleIcon name="menu" size={14} />
              </button>
              <Breadcrumbs pathname={pathname} />
            </div>
            <div className="subbar-right">
              {/* <button
                className="subbar-icon-btn"
                type="button"
                aria-label="Toggle navigation panel"
                title="Toggle navigation panel"
                onClick={toggleNavigation}
              >
                <ConsoleIcon name="split" size={16} />
              </button> */}
              <button
                className="subbar-icon-btn"
                type="button"
                aria-label="Route 53 service info"
                title="Service info"
                onClick={() => setInfoOpen(true)}
              >
                <ConsoleIcon name="info" size={16} />
              </button>
            </div>
          </div>

          <div className={`console-body${desktopSidebarCollapsed ? " sidebar-collapsed" : ""}`}>
            <Sidebar
              pathname={pathname}
              open={mobileSidebarOpen}
              onNavigate={() => setMobileSidebarOpen(false)}
            />
            <main className="console-main">
              <div className="console-content">{children}</div>
            </main>
          </div>

          <footer className="console-footer">
            <div className="footer-left">
              <span className="footer-action">
                <ConsoleIcon name="terminal" size={13} />
                <span>CloudShell</span>
              </span>
              <button className="footer-action" type="button" onClick={() => setInfoOpen(true)}>
                Feedback
              </button>
            </div>
            <div className="footer-right">
              <span>AWS Route 53 Clone · Global service</span>
              <span>Local development console</span>
            </div>
          </footer>
        </div>
      )}

      <Modal
        open={shortcutsOpen}
        title="Keyboard shortcuts"
        description="Use these shortcuts anywhere in the console, except while typing in a field."
        onClose={() => setShortcutsOpen(false)}
        footer={
          <button className="secondary-button" type="button" onClick={() => setShortcutsOpen(false)}>
            Close
          </button>
        }
      >
        <dl className="shortcut-list">
          <dt><kbd>/</kbd> or <kbd>Option+S</kbd></dt>
          <dd>Focus console search</dd>
          <dt><kbd>G</kbd>, then <kbd>Z</kbd></dt>
          <dd>Open hosted zones</dd>
          <dt><kbd>?</kbd></dt>
          <dd>Show keyboard shortcuts</dd>
          <dt><kbd>Esc</kbd></dt>
          <dd>Close this dialog</dd>
        </dl>
      </Modal>

      <Modal
        open={infoOpen}
        variant="side-panel"
        title="Amazon Route 53"
        description="Domain Name System (DNS) web service."
        onClose={() => setInfoOpen(false)}
        footer={
          <button className="secondary-button" type="button" onClick={() => setInfoOpen(false)}>
            Close
          </button>
        }
      >
        <div style={{ display: "grid", gap: 12, fontSize: 13, lineHeight: 1.55 }}>
          <p style={{ margin: 0 }}>
            Route 53 connects user requests to internet applications by translating human-readable domain names into IP addresses.
          </p>
          <div className="aws-info-banner">
            <span className="aws-info-banner-icon" aria-hidden="true">i</span>
            <div>
              <strong>Connected backend capabilities:</strong> Hosted zones (create, edit, delete, bulk delete, BIND/JSON export) and DNS records (create, bulk create, edit, delete, bulk delete, BIND import, Simple/Weighted/Latency/Failover routing).
            </div>
          </div>
          <p className="muted-text" style={{ margin: 0 }}>
            Sections without backend endpoints (Health checks, Traffic policies, Resolver, Profiles, Domains, CIDR collections, DNS Firewall) display AWS-faithful interfaces clearly marked as simulated/read-only.
          </p>
        </div>
      </Modal>
    </ToastProvider>
  );
}
