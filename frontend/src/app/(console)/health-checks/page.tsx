"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";

interface SampleHealthCheck {
  id: string;
  name: string;
  status: "Healthy" | "Insufficient data";
  description: string;
  protocol: string;
  port: number;
  path: string;
  interval: string;
}

const sampleChecks: SampleHealthCheck[] = [
  {
    id: "hc-01a2b3c4",
    name: "us-east-1.app.example.test",
    status: "Healthy",
    description: "https://us-east-1.app.example.test:443/health",
    protocol: "HTTPS",
    port: 443,
    path: "/health",
    interval: "30 seconds (standard)",
  },
  {
    id: "hc-05d6e7f8",
    name: "us-west-2.app.example.test",
    status: "Healthy",
    description: "https://us-west-2.app.example.test:443/health",
    protocol: "HTTPS",
    port: 443,
    path: "/health",
    interval: "30 seconds (standard)",
  },
];

const sampleCheckers = [
  ["Asia Pacific (Tokyo)", "15.177.46.112", "Mar 30, 2026 4:30:31 PM UTC", "Success: HTTP Status Code 200"],
  ["Asia Pacific (Tokyo)", "15.177.42.112", "Mar 30, 2026 4:30:16 PM UTC", "Success: HTTP Status Code 200"],
  ["Asia Pacific (Singapore)", "15.177.50.114", "Mar 30, 2026 4:30:17 PM UTC", "Success: HTTP Status Code 200"],
  ["Asia Pacific (Sydney)", "15.177.62.112", "Mar 30, 2026 4:30:34 PM UTC", "Success: HTTP Status Code 200"],
  ["EU (Ireland)", "15.177.34.112", "Mar 30, 2026 4:30:34 PM UTC", "Success: HTTP Status Code 200"],
  ["South America (São Paulo)", "15.177.26.112", "Mar 30, 2026 4:30:30 PM UTC", "Success: HTTP Status Code 200"],
  ["US East (N. Virginia)", "15.177.2.114", "Mar 30, 2026 4:30:31 PM UTC", "Success: HTTP Status Code 200"],
  ["US West (N. California)", "15.177.10.112", "Mar 30, 2026 4:30:31 PM UTC", "Success: HTTP Status Code 200"],
  ["US West (Oregon)", "15.177.18.112", "Mar 30, 2026 4:30:36 PM UTC", "Success: HTTP Status Code 200"],
];

type DetailTab = "Info" | "Monitoring" | "Alarms" | "Tags" | "Health checkers" | "Latency";

export default function HealthChecksRoute() {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(sampleChecks[0].id);
  const [activeTab, setActiveTab] = useState<DetailTab>("Health checkers");
  const [checkerMode, setCheckerMode] = useState<"current" | "failed">("current");
  const [infoModalOpen, setInfoModalOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? sampleChecks.filter(
          (item) => item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q),
        )
      : sampleChecks;
  }, [query]);

  const selected = sampleChecks.find((item) => item.id === selectedId) ?? sampleChecks[0];

  return (
    <>
      <div className="aws-info-banner" style={{ marginBottom: 14 }}>
        <span className="aws-info-banner-icon" aria-hidden="true">i</span>
        <div>
          <strong>Simulated console preview:</strong> Health checks are not backed by a database or backend API in this application. Displayed health status and checker IPs are illustrative sample data.
        </div>
      </div>

      <section className="console-panel" style={{ padding: "14px 16px" }}>
        <div className="hc-toolbar-bar">
          <div className="hc-toolbar-actions">
            <button type="button" className="hc-classic-primary" onClick={() => setInfoModalOpen(true)}>
              Create health check
            </button>
            <button type="button" className="hc-classic-secondary" onClick={() => setInfoModalOpen(true)}>
              Delete health check
            </button>
            <button type="button" className="hc-classic-secondary" onClick={() => setInfoModalOpen(true)}>
              Edit health check
            </button>
          </div>
          <div className="hc-toolbar-actions">
            <button type="button" className="hc-classic-secondary" aria-label="Refresh health checks" onClick={() => setQuery("")}>
              ↻
            </button>
            <button type="button" className="hc-classic-secondary" aria-label="Help" onClick={() => setInfoModalOpen(true)}>
              ?
            </button>
          </div>
        </div>

        <div className="hc-toolbar-bar">
          <label className="search-control" style={{ maxWidth: 320 }}>
            <span className="visually-hidden">Filter by keyword</span>
            <input
              type="search"
              placeholder="Filter by keyword"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            « ‹ <strong>1 to {filtered.length}</strong> of <strong>{filtered.length} health checks</strong> › »
          </span>
        </div>

        <div className="table-scroll" style={{ border: "1px solid var(--border)", borderRadius: 4 }}>
          <table className="resource-table">
            <thead>
              <tr>
                <th className="selection-cell" scope="col">
                  <input type="checkbox" checked={false} readOnly aria-label="Health check selection" />
                </th>
                <th>Name ▲</th>
                <th>Status</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const isSelected = item.id === selected.id;
                return (
                  <tr
                    key={item.id}
                    className={isSelected ? "row-selected" : undefined}
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <td className="selection-cell">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => setSelectedId(item.id)}
                        aria-label={`Select ${item.name}`}
                      />
                    </td>
                    <td className="table-link">{item.name}</td>
                    <td>
                      <div className="hc-status-bar-wrap">
                        <div className="hc-timeline-col">
                          <div className={`hc-timeline-bar${item.status === "Healthy" ? "" : " warn"}`} />
                          <div className="hc-timeline-labels">
                            <span>a day ago</span>
                            <span>a minute ago</span>
                          </div>
                        </div>
                        <span className="hc-healthy-text">{item.status}</span>
                      </div>
                    </td>
                    <td>{item.description}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <section className="hc-split-pane" aria-label="Selected health check details">
          <div className="hc-detail-tabs">
            <div className="hc-detail-tab-list" role="tablist">
              {(["Info", "Monitoring", "Alarms", "Tags", "Health checkers", "Latency"] as DetailTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  className={`hc-detail-tab${activeTab === tab ? " active" : ""}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="hc-detail-body">
            {activeTab === "Health checkers" ? (
              <>
                <div className="hc-checker-controls">
                  <label>
                    <input
                      type="radio"
                      name="checker-mode"
                      checked={checkerMode === "current"}
                      onChange={() => setCheckerMode("current")}
                    />
                    <span>View current status</span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="checker-mode"
                      checked={checkerMode === "failed"}
                      onChange={() => setCheckerMode("failed")}
                    />
                    <span>View last failed check</span>
                  </label>
                  <button type="button" className="hc-classic-secondary" onClick={() => setCheckerMode("current")}>
                    ↻ Refresh
                  </button>
                </div>

                {checkerMode === "failed" ? (
                  <p className="muted-text" style={{ margin: "8px 0" }}>
                    No recent failed health checks recorded for {selected.name}.
                  </p>
                ) : (
                  <div className="table-scroll" style={{ border: "1px solid var(--border)" }}>
                    <table className="resource-table">
                      <thead>
                        <tr>
                          <th>Health checker region ▲</th>
                          <th>Health checker IP</th>
                          <th>Last checked</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sampleCheckers.map(([region, ip, checked, status], idx) => (
                          <tr key={`${region}-${idx}`}>
                            <td>{region}</td>
                            <td className="mono-text">{ip}</td>
                            <td>{checked}</td>
                            <td>{status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : activeTab === "Info" ? (
              <dl className="zone-summary-grid" style={{ padding: 0, borderTop: 0 }}>
                <div>
                  <dt>Health check ID</dt>
                  <dd className="mono-text">{selected.id}</dd>
                </div>
                <div>
                  <dt>Name</dt>
                  <dd>{selected.name}</dd>
                </div>
                <div>
                  <dt>Protocol / Port</dt>
                  <dd>{selected.protocol} : {selected.port}</dd>
                </div>
                <div>
                  <dt>Path</dt>
                  <dd className="mono-text">{selected.path}</dd>
                </div>
                <div>
                  <dt>Request interval</dt>
                  <dd>{selected.interval}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd className="hc-healthy-text">{selected.status}</dd>
                </div>
              </dl>
            ) : (
              <p className="muted-text" style={{ margin: 0 }}>
                {activeTab} telemetry for <strong>{selected.name}</strong> is unavailable in this local clone (no backend health-check API).
              </p>
            )}
          </div>
        </section>
      </section>

      <Modal
        open={infoModalOpen}
        title="Health check management unavailable"
        onClose={() => setInfoModalOpen(false)}
        footer={
          <button type="button" className="secondary-button" onClick={() => setInfoModalOpen(false)}>
            Close
          </button>
        }
      >
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
          Creating, editing, and deleting Route 53 health checks require backend API endpoints that are not implemented in this project. Use Hosted zones and DNS records for persisted operations.
        </p>
      </Modal>
    </>
  );
}
