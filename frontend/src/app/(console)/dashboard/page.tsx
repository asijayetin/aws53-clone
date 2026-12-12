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
    <section className="dashboard-stat-grid" aria-label="Route 53 resource totals">
      <article className="console-panel dashboard-stat"><span>Hosted zones</span><strong>{loading ? "—" : zones.length.toLocaleString()}</strong><Link href="/hosted-zones">View hosted zones</Link></article>
      <article className="console-panel dashboard-stat"><span>DNS records</span><strong>{loading ? "—" : recordCount.toLocaleString()}</strong><Link href="/hosted-zones">Manage DNS records</Link></article>
      <article className="console-panel dashboard-stat"><span>Public zones</span><strong>{loading ? "—" : zones.filter((zone) => zone.zone_type === "public").length.toLocaleString()}</strong><span className="dashboard-stat-note">Across this mock account</span></article>
      <article className="console-panel dashboard-stat"><span>Private zones</span><strong>{loading ? "—" : zones.filter((zone) => zone.zone_type === "private").length.toLocaleString()}</strong><span className="dashboard-stat-note">Across this mock account</span></article>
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
