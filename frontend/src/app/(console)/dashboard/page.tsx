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
      <article className="console-panel dashboard-feature-card"><h2>DNS management</h2><strong>{loading ? "—" : zones.length.toLocaleString()}</strong><Link href="/hosted-zones">Hosted zones</Link><span className="dashboard-feature-description">Create hosted zones and manage DNS records for your domains.</span><Link className="secondary-button" href="/hosted-zones">View hosted zones</Link></article>
      <article className="console-panel dashboard-feature-card"><h2>Traffic management</h2><strong>0</strong><Link href="/traffic-policies/policy-records">Policy records</Link><span className="dashboard-feature-description">Review traffic policies and policy records in this mock account.</span><Link className="secondary-button" href="/traffic-policies">View traffic policies</Link></article>
      <article className="console-panel dashboard-feature-card"><h2>Availability monitoring</h2><span className="dashboard-feature-description">Health checks monitor endpoints and help route queries to healthy resources.</span><Link className="secondary-button" href="/health-checks">View health checks</Link></article>
      <article className="console-panel dashboard-feature-card"><h2>Domain registration</h2><span className="dashboard-feature-description">Review registered domains and pending registration requests.</span><Link className="secondary-button" href="/domains/registered">View registered domains</Link></article>
      <article className="console-panel dashboard-feature-card"><h2>Readiness check</h2><strong>0</strong><Link href="/health-checks">Readiness checks</Link><span className="dashboard-feature-description">Readiness checks are shown as a mock section for this assignment.</span></article>
      <article className="console-panel dashboard-feature-card"><h2>Routing control</h2><strong>0</strong><Link href="/traffic-policies">Control panels</Link><span className="dashboard-feature-description">Routing control resources are not configured in the sample account.</span></article>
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
