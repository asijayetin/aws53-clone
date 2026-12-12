"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties, type PointerEvent, type KeyboardEvent } from "react";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

const SIDEBAR_MIN_WIDTH = 180;
const SIDEBAR_MAX_WIDTH = 360;
const SIDEBAR_DEFAULT_WIDTH = 224;

interface NavigationItem {
  label: string;
  href: string;
  badge?: string;
}

interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

const topLevelItems: NavigationItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Hosted zones", href: "/hosted-zones" },
  { label: "Health checks", href: "/health-checks" },
  { label: "Profiles", href: "/profiles", badge: "New" },
];

const navigationGroups: NavigationGroup[] = [
  {
    label: "IP-based routing",
    items: [{ label: "CIDR collections", href: "/ip-based-routing/cidr-collections" }],
  },
  {
    label: "Traffic flow",
    items: [
      { label: "Traffic policies", href: "/traffic-policies" },
      { label: "Policy records", href: "/traffic-policies/policy-records" },
    ],
  },
  {
    label: "Domains",
    items: [
      { label: "Registered domains", href: "/domains/registered" },
      { label: "Requests", href: "/domains/requests" },
    ],
  },
  {
    label: "Resolver",
    items: [
      { label: "VPCs", href: "/resolver/vpcs" },
      { label: "Inbound endpoints", href: "/resolver/inbound-endpoints" },
      { label: "Outbound endpoints", href: "/resolver/outbound-endpoints" },
      { label: "Rules", href: "/resolver/rules" },
      { label: "Query logging", href: "/resolver/query-logging" },
      { label: "Outposts", href: "/resolver/outposts" },
    ],
  },
];

function isRouteActive(href: string, pathname: string) {
  if (href === "/traffic-policies") {
    return pathname === "/traffic-policies";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({
  pathname,
  open,
  onNavigate,
}: {
  pathname: string;
  open: boolean;
  onNavigate: () => void;
}) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [width, setWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const [resizing, setResizing] = useState(false);
  const resizeStart = useRef({ x: 0, width: SIDEBAR_DEFAULT_WIDTH });
  const backdropTouchStart = useRef<{ x: number; y: number } | null>(null);

  function handleResizeStart(event: PointerEvent<HTMLButtonElement>) {
    if (window.matchMedia("(max-width: 960px)").matches) return;
    event.preventDefault();
    resizeStart.current = { x: event.clientX, width };
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizing(true);
  }

  function handleResizeMove(event: PointerEvent<HTMLButtonElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const nextWidth = resizeStart.current.width + event.clientX - resizeStart.current.x;
    setWidth(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, nextWidth)));
  }

  function handleResizeEnd(event: PointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setResizing(false);
  }

  function handleResizeKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const change = event.key === "ArrowRight" ? 16 : -16;
      setWidth((current) => Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, current + change)));
    } else if (event.key === "Home") {
      event.preventDefault();
      setWidth(SIDEBAR_MIN_WIDTH);
    } else if (event.key === "End") {
      event.preventDefault();
      setWidth(SIDEBAR_MAX_WIDTH);
    }
  }

  function handleBackdropPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "touch") return;
    backdropTouchStart.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleBackdropPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const start = backdropTouchStart.current;
    if (event.pointerType !== "touch" || !start) return;
    if (Math.max(Math.abs(event.clientX - start.x), Math.abs(event.clientY - start.y)) < 12) return;
    backdropTouchStart.current = null;
    event.preventDefault();
    onNavigate();
  }

  return (
    <>
      {open ? (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={onNavigate}
          onPointerDown={handleBackdropPointerDown}
          onPointerMove={handleBackdropPointerMove}
          onPointerUp={() => { backdropTouchStart.current = null; }}
          onPointerCancel={() => { backdropTouchStart.current = null; }}
        />
      ) : null}
      <aside
        className={`console-sidebar${open ? " sidebar-open" : ""}${resizing ? " sidebar-resizing" : ""}`}
        aria-label="Route 53 navigation"
        style={{ "--sidebar-width": `${width}px` } as CSSProperties}
      >
        <button
          className="sidebar-resize-handle"
          type="button"
          role="separator"
          aria-label="Resize navigation panel"
          aria-orientation="vertical"
          aria-valuemin={SIDEBAR_MIN_WIDTH}
          aria-valuemax={SIDEBAR_MAX_WIDTH}
          aria-valuenow={width}
          title="Drag to resize; use left and right arrow keys"
          onPointerDown={handleResizeStart}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeEnd}
          onPointerCancel={handleResizeEnd}
          onDoubleClick={() => setWidth(SIDEBAR_DEFAULT_WIDTH)}
          onKeyDown={handleResizeKeyDown}
        />
        <div className="sidebar-header-row">
          <Link className="sidebar-title" href="/dashboard" onClick={onNavigate}>Route 53</Link>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-top-links">
            {topLevelItems.map((item) => {
              const active = isRouteActive(item.href, pathname);
              return (
                <Link
                  className={`nav-link${active ? " nav-link-active" : ""}`}
                  href={item.href}
                  key={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                >
                  <span>{item.label}</span>
                  {item.badge ? <span className="nav-new-badge">{item.badge}</span> : null}
                </Link>
              );
            })}
          </div>

          {navigationGroups.map((group) => {
            const collapsed = collapsedGroups[group.label] ?? false;
            const expanded = !collapsed;
            const groupId = `nav-group-${group.label.toLowerCase().replaceAll(" ", "-")}`;
            return (
              <section className="nav-group" key={group.label}>
                <button
                  className="nav-group-toggle"
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={groupId}
                  onClick={() => setCollapsedGroups((current) => ({ ...current, [group.label]: !collapsed }))}
                >
                  <span className={`nav-group-triangle${expanded ? " expanded" : ""}`} aria-hidden="true">▶</span>
                  <span>{group.label}</span>
                </button>
                {expanded ? (
                  <div id={groupId} className="nav-group-items">
                    {group.items.map((item) => {
                      const active = isRouteActive(item.href, pathname);
                      return (
                        <Link
                          className={`nav-link${active ? " nav-link-active" : ""}`}
                          href={item.href}
                          key={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={onNavigate}
                        >
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </nav>

        <div className="sidebar-external-section">
          <Link
            className={`sidebar-external-link${pathname.startsWith("/dns-firewall") ? " nav-link-active" : ""}`}
            href="/dns-firewall/rule-groups"
            onClick={onNavigate}
          >
            <span>DNS Firewall</span>
            <ConsoleIcon name="external" size={13} />
          </Link>
        </div>
      </aside>
    </>
  );
}
