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
  const publicCount = useMemo(() => zones.filter((zone) => zone.zone_type === "public").length, [zones]);
  const privateCount = useMemo(() => zones.filter((zone) => zone.zone_type === "private").length, [zones]);

  const featureCards = [
    {
      title: "Hosted zones",
      description: "Manage DNS records that route internet and VPC traffic for your domains.",
      href: "/hosted-zones",
      action: "View hosted zones",
      status: loading ? "Loading…" : `${zones.length} active`,
    },
    {
      title: "Health checks",
      description: "Monitor endpoint availability and configure DNS failover readiness.",
      href: "/health-checks",
      action: "View health checks",
      status: "Simulated preview",
    },
    {
      title: "Traffic flow",
      description: "Build visual routing trees with traffic policies and policy records.",
      href: "/traffic-policies",
      action: "View traffic policies",
      status: "Simulated preview",
    },
    {
      title: "Resolver",
      description: "Configure inbound/outbound endpoints, forwarding rules, and VPC associations.",
      href: "/resolver",
      action: "Open Resolver",
      status: "Simulated preview",
    },
    {
      title: "Registered domains",
      description: "Review domain registration lifecycle, auto-renewal, and transfer requests.",
      href: "/domains/registered",
      action: "View domains",
      status: "Simulated preview",
    },
    {
      title: "Route 53 Profiles",
      description: "Share baseline DNS Firewall and Resolver configurations across VPCs.",
      href: "/profiles",
      action: "View profiles",
      status: "Simulated preview",
    },
  ];

  useEffect(() => {
    let active = true;
    listHostedZones()
      .then((items) => {
        if (active) setZones(items);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "Could not load Route 53 resources.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <PageHeader
        title="Route 53 dashboard"
        description="Amazon Route 53 is a scalable Domain Name System (DNS) web service. Manage hosted zones, DNS records, and routing policies."
        actions={
          <Link className="primary-button" href="/hosted-zones/new">
            Create hosted zone
          </Link>
        }
      />

      {error ? (
        <div className="inline-error" role="alert" style={{ marginLeft: 0, marginRight: 0 }}>
          <strong>Could not load dashboard resources</strong>
          <p>{error}</p>
          <button className="secondary-button" type="button" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      ) : null}

      <section className="dashboard-grid" aria-label="DNS management summary">
        <article className="console-panel dashboard-card">
          <h2>DNS management</h2>
          <p className="dashboard-card-sub">Persisted hosted zones and DNS records in this account</p>
          <div className="dashboard-metrics-row">
            <div className="dashboard-metric-item">
              <span>Hosted zones</span>
              <strong>{loading ? "—" : zones.length.toLocaleString()}</strong>
            </div>
            <div className="dashboard-metric-item">
              <span>Public / Private</span>
              <strong>{loading ? "—" : `${publicCount} / ${privateCount}`}</strong>
            </div>
            <div className="dashboard-metric-item">
              <span>DNS records</span>
              <strong>{loading ? "—" : recordCount.toLocaleString()}</strong>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="primary-button" href="/hosted-zones/new">
              Create hosted zone
            </Link>
            <Link className="secondary-button" href="/hosted-zones">
              Manage hosted zones
            </Link>
          </div>
        </article>

        <article className="console-panel dashboard-card">
          <h2>Get started with Route 53</h2>
          <p className="dashboard-card-sub">Common DNS routing workflows and console capabilities</p>
          <ul style={{ margin: "0 0 14px", paddingLeft: 18, fontSize: 13, lineHeight: 1.65, color: "var(--text-secondary)" }}>
            <li>Create public or private hosted zones with automatic NS and SOA records.</li>
            <li>Add A, AAAA, CNAME, TXT, MX, NS, PTR, SRV, and CAA records.</li>
            <li>Configure Simple, Weighted, Latency, or Failover routing policies.</li>
            <li>Import BIND zone files or export zones in JSON or BIND format.</li>
          </ul>
          <Link className="aws-info-link" href="/hosted-zones">
            Go to Hosted zones ›
          </Link>
        </article>
      </section>

      <section className="dashboard-service-tiles" aria-label="Route 53 features">
        {featureCards.map((card) => (
          <article className="console-panel dashboard-service-tile" key={card.title}>
            <div>
              <h3>{card.title}</h3>
              <p>{card.description}</p>
            </div>
            <div className="dashboard-tile-footer">
              <span className="muted-text">{card.status}</span>
              <Link className="secondary-button compact-button" href={card.href}>
                {card.action}
              </Link>
            </div>
          </article>
        ))}
      </section>

      <section className="console-panel dashboard-zones-panel">
        <div className="panel-heading">
          <div>
            <h2>Hosted zones ({loading ? "…" : zones.length})</h2>
            <p>Domains hosted in Route 53 and their persisted record counts.</p>
          </div>
          <Link className="secondary-button" href="/hosted-zones">
            View all hosted zones
          </Link>
        </div>
        {loading ? (
          <p className="loading-message" role="status">
            Loading Route 53 resources…
          </p>
        ) : zones.length === 0 ? (
          <div className="dashboard-empty">
            <strong>No hosted zones</strong>
            <p>Create a hosted zone to start managing DNS records for a domain.</p>
            <Link className="primary-button" href="/hosted-zones/new">
              Create hosted zone
            </Link>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="dashboard-zone-table">
              <thead>
                <tr>
                  <th>Hosted zone name</th>
                  <th>Type</th>
                  <th>Created by</th>
                  <th>Record count</th>
                  <th>Description</th>
                  <th>Hosted zone ID</th>
                </tr>
              </thead>
              <tbody>
                {zones.slice(0, 8).map((zone) => (
                  <tr key={zone.id}>
                    <td>
                      <Link className="table-link" href={`/hosted-zones/${encodeURIComponent(zone.id)}`}>
                        {zone.name}
                      </Link>
                    </td>
                    <td>{zone.zone_type === "public" ? "Public" : "Private"}</td>
                    <td>Route 53</td>
                    <td>{zone.record_count.toLocaleString()}</td>
                    <td>{zone.description || "—"}</td>
                    <td className="mono-text">{zone.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
