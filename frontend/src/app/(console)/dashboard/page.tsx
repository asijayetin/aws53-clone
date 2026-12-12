"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listHostedZones, type HostedZone } from "@/lib/api/hosted-zones";
import { ApiError } from "@/lib/api/client";
import { PageHeader } from "@/components/ui/PageHeader";

export default function DashboardPage() {
  const [zones, setZones] = useState<HostedZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const recordCount = useMemo(() => zones.reduce((total, zone) => total + zone.record_count, 0), [zones]);
  const dashboardCards = [
    {
      title: "Hosted zones", value: loading ? "—" : zones.length.toLocaleString(), valueLabel: "zones in this account",
      description: "Create zones and manage the DNS records that route traffic for your domains.", href: "/hosted-zones", action: "Manage hosted zones", connected: true,
    },
    {
      title: "Traffic policies", value: "Mock section", valueLabel: "No API data",
      description: "Traffic policies are represented as an assignment placeholder.", href: "/traffic-policies", action: "View traffic policies", connected: false,
    },
    {
      title: "Health checks", value: "Mock section", valueLabel: "No API data",
      description: "Health checks are represented as an assignment placeholder.", href: "/health-checks", action: "View health checks", connected: false,
    },
    {
      title: "Resolver", value: "Mock section", valueLabel: "No API data",
      description: "Open the Resolver section and its sample console pages.", href: "/resolver", action: "Open Resolver", connected: false,
    },
    {
      title: "Profiles", value: "Mock section", valueLabel: "No API data",
      description: "Profiles are shown as an assignment placeholder.", href: "/profiles", action: "View profiles", connected: false,
    },
  ];

  useEffect(() => {
    let active = true;
    listHostedZones().then((items) => { if (active) setZones(items); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load Route 53 resources."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <>
    <PageHeader title="Route 53 dashboard" description="Monitor your hosted zones and DNS records, and open the tools you use most." />
    <section className="dashboard-feature-grid" aria-label="Route 53 service overview">
      {dashboardCards.map((card) => <article className="console-panel dashboard-feature-card" key={card.title}>
        <h2>{card.title}</h2>
        <strong className={card.connected ? "dashboard-card-value" : "dashboard-card-placeholder"}>{card.value}</strong>
        <span className="dashboard-card-value-label">{card.valueLabel}</span>
        <span className="dashboard-feature-description">{card.description}</span>
        <Link className="secondary-button dashboard-card-action" href={card.href}>{card.action}</Link>
      </article>)}
    </section>

    <section className="dashboard-quick-counts" aria-label="DNS resource counts">
      <span>{loading ? "—" : recordCount.toLocaleString()} DNS records</span><span>{loading ? "—" : zones.filter((zone) => zone.zone_type === "public").length.toLocaleString()} public zones</span><span>{loading ? "—" : zones.filter((zone) => zone.zone_type === "private").length.toLocaleString()} private zones</span>
    </section>

    {error ? <div className="inline-error" role="alert"><strong>Could not load dashboard resources</strong><p>{error}</p><button className="secondary-button" type="button" onClick={() => window.location.reload()}>Retry</button></div> : null}

    <section className="console-panel dashboard-zones-panel">
      <div className="panel-heading"><div><h2>Hosted zones</h2><p>Your most recently updated zones and their record counts.</p></div><Link className="primary-button dashboard-action" href="/hosted-zones">Manage hosted zones</Link></div>
      {loading ? <p className="loading-message" role="status">Loading Route 53 resources…</p> : zones.length === 0 ? (
        <div className="dashboard-empty"><strong>No hosted zones yet</strong><p>Create a hosted zone to start managing DNS records. Demo data may reset when the free API service restarts.</p><Link className="primary-button dashboard-action" href="/hosted-zones">Open hosted zones</Link></div>
      ) : (
        <div className="table-scroll"><table className="dashboard-zone-table"><thead><tr><th>Domain name</th><th>Type</th><th>Records</th><th>Description</th></tr></thead><tbody>
          {zones.slice(0, 8).map((zone) => <tr key={zone.id}><td><Link className="table-link" href={`/hosted-zones/${encodeURIComponent(zone.id)}`}>{zone.name}</Link></td><td>{zone.zone_type === "public" ? "Public hosted zone" : "Private hosted zone"}</td><td>{zone.record_count}</td><td>{zone.description || "—"}</td></tr>)}
        </tbody></table></div>
      )}
    </section>
  </>;
}
