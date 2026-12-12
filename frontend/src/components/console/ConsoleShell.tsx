"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppHeader } from "./AppHeader";
import { Breadcrumbs } from "./Breadcrumbs";
import { Sidebar } from "./Sidebar";
import { ToastProvider } from "@/components/ui/ToastProvider";

export function ConsoleShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);

  function toggleNavigation() {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setMobileSidebarOpen((open) => !open);
    } else {
      setDesktopSidebarCollapsed((collapsed) => !collapsed);
    }
  }

  return (
    <ToastProvider>
      <div className="console-app">
        <AppHeader onMenuClick={toggleNavigation} />
        <div className={`console-body${desktopSidebarCollapsed ? " sidebar-collapsed" : ""}`}>
          <Sidebar pathname={pathname} open={mobileSidebarOpen} onNavigate={() => setMobileSidebarOpen(false)} />
          <main className="console-main">
            <Breadcrumbs pathname={pathname} />
            <div className="console-content">{children}</div>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
