"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";
import type { ReactNode } from "react";
import { listHostedZones, type HostedZone } from "@/lib/api/hosted-zones";
import { ApiError } from "@/lib/api/client";

function DashboardCard({ title, description, href, action, icon, children }: { title: string; description: string; href: string; action: string; icon: "zones" | "policies" | "health" | "globe"; children: ReactNode }) {
  return <section className="console-panel dashboard-card"><div className="dashboard-card-head"><span className="dashboard-card-icon"><ConsoleIcon name={icon} size={20} /></span><div><h2>{title}</h2><p>{description}</p></div></div><div className="dashboard-card-content">{children}</div><Link className="dashboard-action" href={href}>{action} <span aria-hidden="true">→</span></Link></section>;
}

export default function DashboardPage() {
  const [zones, setZones] = useState<HostedZone[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listHostedZones().then((items) => { if (active) setZones(items); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof ApiError ? cause.message : "Hosted zone totals could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const recordCount = zones.reduce((total, zone) => total + zone.record_count, 0);

  return <>
    <PageHeader title="Route 53 dashboard" description="Manage DNS, traffic routing, and application availability from one place." />
    {error ? <div className="inline-error" role="alert"><strong>Some dashboard totals are unavailable</strong><p>{error}</p></div> : null}
    <section className="dashboard-overview" aria-label="Route 53 resource summary">
      <article className="console-panel overview-stat"><span>Hosted zones</span><strong>{loading ? "—" : zones.length.toLocaleString()}</strong><small>{loading ? "Loading" : `${recordCount.toLocaleString()} DNS records`}</small></article>
      <article className="console-panel overview-stat"><span>Traffic policies</span><strong>2</strong><small>Sample policies</small></article>
      <article className="console-panel overview-stat"><span>Health checks</span><strong>2</strong><small>Sample checks</small></article>
    </section>
    <div className="dashboard-grid">
      <DashboardCard title="DNS management" description="Hosted zones contain the records that define how traffic is routed for your domains." href="/hosted-zones" action="View hosted zones" icon="zones">
        <div className="dashboard-metric"><strong>{loading ? "—" : zones.length.toLocaleString()}</strong><span>Hosted zones</span></div>
        <div className="dashboard-metric"><strong>{recordCount.toLocaleString()}</strong><span>Resource records</span></div>
      </DashboardCard>
      <DashboardCard title="Traffic management" description="Create policies to route users based on latency, health, location, and more." href="/traffic-policies" action="Manage traffic policies" icon="policies">
        <div className="dashboard-metric"><strong>2</strong><span>Sample policies</span></div>
        <div className="dashboard-metric"><strong>1</strong><span>Policy records</span></div>
      </DashboardCard>
      <DashboardCard title="Availability monitoring" description="Monitor the health of endpoints and route DNS queries to healthy resources." href="/health-checks" action="View health checks" icon="health">
        <div className="dashboard-metric"><strong>2</strong><span>Sample health checks</span></div>
        <p className="dashboard-card-note">Health check activity is available in the local demo console.</p>
      </DashboardCard>
      <DashboardCard title="Resolver and profiles" description="Connect VPCs to your DNS infrastructure and manage reusable DNS configurations." href="/resolver" action="Explore Resolver" icon="globe">
        <div className="dashboard-metric"><strong>2</strong><span>Sample resolver endpoints</span></div>
        <div className="dashboard-metric"><strong>1</strong><span>Sample profile</span></div>
      </DashboardCard>
    </div>
    <section className="dashboard-callout console-panel"><div><h2>Get started with DNS</h2><p>Create a hosted zone for a domain, then add records to control how it resolves.</p></div><Link className="primary-button" href="/hosted-zones">Open hosted zones</Link></section>
  </>;
}
