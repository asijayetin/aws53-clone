"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "./AppHeader";
import { Breadcrumbs } from "./Breadcrumbs";
import { Sidebar } from "./Sidebar";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getSession } from "@/lib/api/auth";
import { Modal } from "@/components/ui/Modal";

export function ConsoleShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [authState, setAuthState] = useState<"checking" | "authenticated" | "unavailable">("checking");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const lastShortcut = useRef<{ key: string; time: number }>({ key: "", time: 0 });

  useEffect(() => {
    let active = true;
    getSession().then((session) => {
      if (!active) return;
      if (session.authenticated) setAuthState("authenticated");
      else router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }).catch(() => { if (active) setAuthState("unavailable"); });
    return () => { active = false; };
  }, [pathname, router]);

  useEffect(() => {
    if (authState !== "authenticated") return;
    function handleShortcut(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShortcutsOpen(false);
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
  }, [authState, router]);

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
        <AppHeader onMenuClick={toggleNavigation} onHelpClick={() => setShortcutsOpen(true)} />
        <div className={`console-body${desktopSidebarCollapsed ? " sidebar-collapsed" : ""}`}>
          <Sidebar pathname={pathname} open={mobileSidebarOpen} onNavigate={() => setMobileSidebarOpen(false)} />
          <main className="console-main">
            <Breadcrumbs pathname={pathname} />
            <div className="console-content">{children}</div>
          </main>
        </div>
        <footer className="console-footer"><span>AWS Route 53 Clone · Mock account</span><span>Route 53 · Global service</span></footer>
      </div>}
      <Modal open={shortcutsOpen} title="Keyboard shortcuts" description="Use these shortcuts anywhere in the console, except while typing in a field." onClose={() => setShortcutsOpen(false)} footer={<button className="secondary-button" type="button" onClick={() => setShortcutsOpen(false)}>Close</button>}>
        <dl className="shortcut-list"><dt><kbd>/</kbd></dt><dd>Focus console search</dd><dt><kbd>G</kbd>, then <kbd>Z</kbd></dt><dd>Open hosted zones</dd><dt><kbd>?</kbd></dt><dd>Show keyboard shortcuts</dd><dt><kbd>Esc</kbd></dt><dd>Close this dialog</dd></dl>
      </Modal>
    </ToastProvider>
  );
}
