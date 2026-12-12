"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { SampleResourceTable } from "@/components/console/SampleResourceTable";

const samplePolicies = [
  ["local-zone-demo", "A", "1", "Active"],
  ["website-routing", "A", "2", "Active"],
  ["regional-failover", "CNAME", "1", "Draft"],
];

const localZones = [
  "Atlanta, US",
  "Auckland, New Zealand",
  "Bangkok, Thailand",
  "Boston, US",
  "Buenos Aires, Argentina",
  "Chicago, US",
  "Copenhagen, Denmark",
  "Dallas, US",
  "Delhi, India",
  "Denver, US",
  "Hamburg, Germany",
];

export default function TrafficPoliciesRoute() {
  const [view, setView] = useState<"list" | "builder">("list");
  const [policyName, setPolicyName] = useState("local-zone-demo");
  const [dnsType, setDnsType] = useState("A: IP address in IPv4 format");
  const [endpointLocation, setEndpointLocation] = useState("AWS Local Zone");
  const [localZone, setLocalZone] = useState("Atlanta, US");
  const [bias, setBias] = useState(0);

  return (
    <>
      <PageHeader
        title="Traffic policies"
        description="Create visual routing policies that describe how DNS traffic should reach your resources."
        actions={
          view === "list" ? (
            <button type="button" className="primary-button" onClick={() => setView("builder")}>
              Create traffic policy
            </button>
          ) : (
            <button type="button" className="secondary-button" onClick={() => setView("list")}>
              Back to traffic policies
            </button>
          )
        }
      />

      <div className="aws-info-banner" style={{ marginBottom: 16 }}>
        <span className="aws-info-banner-icon" aria-hidden="true">i</span>
        <div>
          <strong>Simulated preview:</strong> Traffic policies and the Traffic Flow visual editor are UI previews only. The current backend API does not store or evaluate traffic policies.
        </div>
      </div>

      {view === "list" ? (
        <section className="console-panel resource-section-panel">
          <div className="panel-heading">
            <div>
              <h2>Traffic policies ({samplePolicies.length})</h2>
              <p>Sample routing policy definitions in this console.</p>
            </div>
            <button type="button" className="secondary-button" onClick={() => setView("builder")}>
              Open visual editor
            </button>
          </div>
          <SampleResourceTable
            title="Traffic policies"
            columns={["Policy name", "DNS type", "Versions", "Status"]}
            rows={samplePolicies}
            onRowClick={(row) => {
              setPolicyName(row[0]);
              setView("builder");
            }}
          />
          <p className="resource-data-note">
            Select a policy or click Create traffic policy to inspect the Traffic Flow visual rule builder preview.
          </p>
        </section>
      ) : (
        <section aria-label="Traffic flow visual editor">
          <div className="tf-canvas-header">
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 16 }}>Create traffic policy &quot;{policyName}&quot; v1</strong>
              <button type="button" className="neutral-button compact-button" disabled title="Unavailable in backend">
                Import traffic policy
              </button>
            </div>
            <span className="muted-text">Visual editor preview (not persisted)</span>
          </div>

          <div className="tf-canvas">
            <div className="tf-flow-stack">
              <div className="tf-node">
                <div className="tf-node-header">
                  <span>Start point</span>
                </div>
                <div className="tf-node-body">
                  <label style={{ display: "grid", gap: 4, fontWeight: 700 }}>
                    <span>DNS type</span>
                    <select
                      value={dnsType}
                      onChange={(event) => setDnsType(event.target.value)}
                      style={{ height: 30, borderRadius: 4, border: "1px solid var(--border-input)", padding: "0 8px" }}
                    >
                      <option>A: IP address in IPv4 format</option>
                      <option>AAAA: IP address in IPv6 format</option>
                      <option>CNAME: Canonical name</option>
                      <option>TXT: Text record</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="tf-connector-vertical">
                <div className="tf-line-v" />
                <div className="tf-plus-node" aria-hidden="true">+</div>
                <div className="tf-line-v" />
              </div>

              <div className="tf-rule-row">
                <div className="tf-node" style={{ width: 340 }}>
                  <div className="tf-node-header">
                    <span>Geoproximity rule</span>
                    <span aria-hidden="true">×</span>
                  </div>
                  <div className="tf-node-body">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 8 }}>
                      <span className="muted-text">Show geoproximity map</span>
                      <span className="mono-text" style={{ fontSize: 11 }}>Region: 1</span>
                    </div>

                    <label style={{ display: "grid", gap: 4 }}>
                      <span style={{ fontWeight: 700 }}>Endpoint Location</span>
                      <select
                        value={endpointLocation}
                        onChange={(event) => setEndpointLocation(event.target.value)}
                        style={{ height: 30, borderRadius: 4, border: "1px solid var(--border-input)", padding: "0 8px" }}
                      >
                        <option>Custom (enter coordinates)</option>
                        <option>AWS Region</option>
                        <option>AWS Local Zone</option>
                      </select>
                    </label>

                    {endpointLocation === "AWS Local Zone" ? (
                      <label style={{ display: "grid", gap: 4 }}>
                        <span style={{ fontWeight: 700 }}>Local Zone</span>
                        <select
                          value={localZone}
                          onChange={(event) => setLocalZone(event.target.value)}
                          style={{ height: 30, borderRadius: 4, border: "1px solid var(--border-input)", padding: "0 8px" }}
                        >
                          {localZones.map((zone) => (
                            <option key={zone} value={zone}>
                              {zone}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    <label style={{ display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ fontWeight: 700 }}>Bias</span>
                        <span className="mono-text">{bias}</span>
                      </div>
                      <input
                        type="range"
                        min={-99}
                        max={99}
                        value={bias}
                        onChange={(event) => setBias(Number(event.target.value))}
                        style={{ accentColor: "#7c3aed" }}
                      />
                    </label>
                  </div>
                </div>

                <div className="tf-line-h" />
                <div className="tf-connect-to">+ Connect to...</div>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
