"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import {
  createDnsRecords,
  DNS_RECORD_TYPES,
  type DnsRecordInput,
  type DnsRecordType,
  type FailoverRole,
  type RoutingPolicy,
} from "@/lib/api/dns-records";
import { getHostedZone, type HostedZone } from "@/lib/api/hosted-zones";

interface DraftRecord {
  key: string;
  name: string;
  type: DnsRecordType;
  ttl: string;
  values: string;
  routingPolicy: RoutingPolicy;
  setIdentifier: string;
  weight: string;
  region: string;
  failoverRole: FailoverRole;
  aliasEnabled: boolean;
  collapsed: boolean;
}

const newDraft = (routingPolicy: RoutingPolicy = "simple"): DraftRecord => ({
  key: crypto.randomUUID(),
  name: "",
  type: "A",
  ttl: "300",
  values: "",
  routingPolicy,
  setIdentifier: "",
  weight: "70",
  region: "",
  failoverRole: "primary",
  aliasEnabled: false,
  collapsed: false,
});

const recordTypeLabels: Record<DnsRecordType, string> = {
  A: "A – Routes traffic to an IPv4 address and some AWS resources",
  AAAA: "AAAA – Routes traffic to an IPv6 address and some AWS resources",
  CNAME: "CNAME – Routes traffic to another domain name and some AWS resources",
  MX: "MX – Specifies mail servers",
  TXT: "TXT – Used to verify email senders and specify application-specific values",
  PTR: "PTR – Maps an IP address to a domain name",
  SRV: "SRV – Specifies servers providing specific services",
  SPF: "SPF",
  NAPTR: "NAPTR",
  CAA: "CAA – Restricts CAs that can issue certificates",
  DS: "DS",
  NS: "NS – Routes traffic for subdomains",
  SOA: "SOA (managed by hosted zone)",
} as Record<DnsRecordType, string>;

const valueHint: Record<DnsRecordType, string> = {
  A: "Enter multiple values on separate lines (for example, 192.0.2.235).",
  AAAA: "Enter multiple IPv6 values on separate lines.",
  CNAME: "Enter canonical domain name on separate lines.",
  TXT: "Enter text values on separate lines.",
  MX: "Priority and mail server separated by a Tab (for example: 10<Tab>mail.example.com.)",
  NS: "Enter name servers on separate lines.",
  PTR: "Enter target domain names on separate lines.",
  SRV: "Priority, weight, port, target separated by Tabs.",
  CAA: "Flags, tag, value separated by Tabs (for example: 0<Tab>issue<Tab>letsencrypt.org).",
  SOA: "Managed by the hosted zone; import a BIND file to update SOA parameters.",
};

function parseValues(type: DnsRecordType, text: string): DnsRecordInput["values"] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) throw new Error("Add at least one record value.");
  return lines.map((line): Record<string, string | number> => {
    if (type === "MX" || type === "SRV" || type === "CAA" || type === "SOA") {
      const fields = line.split("\t").map((field) => field.trim());
      const integer = (raw: string | undefined, label: string) => {
        if (!raw || !/^\d+$/.test(raw)) throw new Error(`${label} must be a whole number. Separate fields with Tab.`);
        return Number(raw);
      };
      if (type === "MX") {
        if (fields.length !== 2 || !fields[1]) throw new Error("Each MX value needs priority and exchange separated by Tab.");
        return { priority: integer(fields[0], "Priority"), exchange: fields[1] };
      }
      if (type === "SRV") {
        if (fields.length !== 4 || !fields[3])
          throw new Error("Each SRV value needs priority, weight, port, and target separated by Tabs.");
        return {
          priority: integer(fields[0], "Priority"),
          weight: integer(fields[1], "Weight"),
          port: integer(fields[2], "Port"),
          target: fields[3],
        };
      }
      if (type === "SOA") throw new Error("SOA records are managed by the hosted zone. Import a BIND file to update them.");
      if (fields.length !== 3 || !partsValid(fields))
        throw new Error("Each CAA value needs flags, tag, and value separated by Tabs.");
      return { flags: integer(fields[0], "Flags"), tag: fields[1], value: fields[2] };
    }
    return { value: line };
  });
}

function partsValid(fields: string[]) {
  return Boolean(fields[1] && fields[2]);
}

export default function CreateDnsRecordsPage() {
  const params = useParams<{ zoneId: string }>();
  const zoneId = params.zoneId;
  const router = useRouter();
  const { notify } = useToast();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [mode, setMode] = useState<"quick" | "wizard-step1" | "wizard-step2">("quick");
  const [wizardPolicy, setWizardPolicy] = useState<RoutingPolicy>("simple");
  const [drafts, setDrafts] = useState<DraftRecord[]>([newDraft()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getHostedZone(zoneId)
      .then(setZone)
      .catch(() => setZone(null));
  }, [zoneId]);

  function updateDraft(key: string, changes: Partial<DraftRecord>) {
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (drafts.some((draft) => draft.aliasEnabled)) {
        throw new Error("Alias records are not supported by the current backend API. Turn off Alias to create a standard DNS record.");
      }
      const records = drafts.map((draft) => {
        const ttl = Number(draft.ttl);
        if (!Number.isInteger(ttl) || ttl < 1 || ttl > 2_147_483_647) {
          throw new Error("TTL must be a whole number greater than zero.");
        }
        const record: DnsRecordInput = {
          name: draft.name.trim() || "@",
          type: draft.type,
          ttl,
          values: parseValues(draft.type, draft.values),
          routing_policy: draft.routingPolicy,
        };
        if (draft.routingPolicy !== "simple") {
          if (!draft.setIdentifier.trim()) throw new Error("Record ID is required for non-simple routing.");
          record.set_identifier = draft.setIdentifier.trim();
        }
        if (draft.routingPolicy === "weighted") {
          const weight = Number(draft.weight);
          if (!Number.isInteger(weight) || weight < 0 || weight > 255) {
            throw new Error("Weight must be a whole number from 0 to 255.");
          }
          record.weight = weight;
        } else if (draft.routingPolicy === "latency") {
          if (!/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/i.test(draft.region.trim())) {
            throw new Error("Enter an AWS region such as us-east-1.");
          }
          record.region = draft.region.trim();
        } else if (draft.routingPolicy === "failover") {
          record.failover_role = draft.failoverRole;
        }
        return record;
      });
      const created = await createDnsRecords(zoneId, records);
      notify({
        title: "DNS records created",
        message: `${created.length} record set${created.length === 1 ? "" : "s"} added.`,
      });
      router.push(`/hosted-zones/${encodeURIComponent(zoneId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create DNS records.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="quick-create-header">
        <h1>{mode === "wizard-step1" ? "Choose routing policy" : "Quick create record"}</h1>
        <button
          type="button"
          className="aws-info-link"
          style={{ textDecoration: "underline", fontSize: 13 }}
          onClick={() => setMode((current) => (current === "quick" ? "wizard-step1" : "quick"))}
        >
          {mode === "quick" ? "Switch to wizard" : "Switch to quick create"}
        </button>
      </header>

      {mode === "wizard-step1" ? (
        <section className="console-panel" style={{ padding: 20 }}>
          <h2 style={{ margin: "0 0 6px", fontSize: 16 }}>Routing policy</h2>
          <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
            Choose how Route 53 responds to DNS queries for this domain.
          </p>
          <div className="wizard-policy-grid">
            {[
              { id: "simple", title: "Simple routing", desc: "Use for a single resource that performs a given function for your domain.", supported: true },
              { id: "weighted", title: "Weighted", desc: "Route traffic to multiple resources in proportions that you specify.", supported: true },
              { id: "latency", title: "Latency", desc: "Route traffic to the AWS Region that provides the best latency.", supported: true },
              { id: "failover", title: "Failover", desc: "Route traffic to an active primary or passive secondary resource.", supported: true },
              { id: "geolocation", title: "Geolocation (Unavailable)", desc: "Not supported by the current backend API.", supported: false },
              { id: "multivalue", title: "Multivalue answer (Unavailable)", desc: "Not supported by the current backend API.", supported: false },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={!item.supported}
                className={`wizard-policy-card${wizardPolicy === item.id ? " selected" : ""}${!item.supported ? " disabled" : ""}`}
                onClick={() => {
                  if (item.supported) setWizardPolicy(item.id as RoutingPolicy);
                }}
              >
                <strong>{item.title}</strong>
                <small>{item.desc}</small>
              </button>
            ))}
          </div>
          <div className="workflow-form-actions">
            <Link className="form-cancel-link" href={`/hosted-zones/${encodeURIComponent(zoneId)}`}>
              Cancel
            </Link>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setDrafts([newDraft(wizardPolicy)]);
                setMode("wizard-step2");
              }}
            >
              Next
            </button>
          </div>
        </section>
      ) : (
        <form className="record-create-form" onSubmit={submit}>
          {drafts.map((draft, index) => (
            <section className="console-panel record-create-card" key={draft.key}>
              <header className="record-create-card-heading">
                <button
                  type="button"
                  className="zone-summary-toggle-btn"
                  style={{ fontSize: 15 }}
                  onClick={() => updateDraft(draft.key, { collapsed: !draft.collapsed })}
                >
                  <span style={{ fontSize: 11 }}>{draft.collapsed ? "▶" : "▼"}</span>
                  <span>Record {index + 1}</span>
                </button>
                <button
                  className="secondary-button compact-button"
                  type="button"
                  disabled={drafts.length === 1 || busy}
                  onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}
                >
                  Delete
                </button>
              </header>

              {!draft.collapsed ? (
                <div className="record-card-body">
                  <div className="record-two-col">
                    <label className="workflow-field">
                      <span className="workflow-field-label-row">
                        <span>Record name</span>
                        <span className="aws-info-link">Info</span>
                      </span>
                      <div className="record-name-control">
                        <input
                          autoComplete="off"
                          placeholder="www"
                          value={draft.name}
                          onChange={(event) => updateDraft(draft.key, { name: event.target.value })}
                        />
                        <span>.{zone?.name ? zone.name.replace(/\.$/, "") : "example.com"}</span>
                      </div>
                      <small>Keep blank to create a record for the root domain.</small>
                    </label>

                    <label className="workflow-field">
                      <span className="workflow-field-label-row">
                        <span>Record type</span>
                        <span className="aws-info-link">Info</span>
                      </span>
                      <select
                        value={draft.type}
                        onChange={(event) =>
                          updateDraft(draft.key, { type: event.target.value as DnsRecordType, values: "" })
                        }
                      >
                        {DNS_RECORD_TYPES.map((type) => (
                          <option value={type} key={type} disabled={type === "SOA"}>
                            {recordTypeLabels[type] ?? type}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div>
                    <div className="alias-toggle-row">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.aliasEnabled}
                        aria-label="Alias"
                        className={`aws-switch${draft.aliasEnabled ? " on" : ""}`}
                        onClick={() => updateDraft(draft.key, { aliasEnabled: !draft.aliasEnabled })}
                      >
                        <span className="aws-switch-knob" />
                      </button>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Alias</span>
                    </div>
                    {draft.aliasEnabled ? (
                      <div className="aws-info-banner" style={{ marginTop: 8 }}>
                        <span className="aws-info-banner-icon" aria-hidden="true">i</span>
                        <div>
                          Alias record targets (ALB, CloudFront, S3, etc.) are not supported by the current backend API. Disable Alias to save standard DNS record values.
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <label className="workflow-field" style={{ maxWidth: "none" }}>
                    <span className="workflow-field-label-row">
                      <span>Value</span>
                      <span className="aws-info-link">Info</span>
                    </span>
                    <textarea
                      required={!draft.aliasEnabled}
                      rows={4}
                      placeholder={draft.type === "A" ? "192.0.2.235" : ""}
                      value={draft.values}
                      onChange={(event) => updateDraft(draft.key, { values: event.target.value })}
                    />
                    <small>{valueHint[draft.type]}</small>
                  </label>

                  <div className="record-two-col">
                    <label className="workflow-field">
                      <span className="workflow-field-label-row">
                        <span>TTL (seconds)</span>
                        <span className="aws-info-link">Info</span>
                      </span>
                      <div className="ttl-row-control">
                        <input
                          type="number"
                          min="1"
                          max="2147483647"
                          required
                          value={draft.ttl}
                          onChange={(event) => updateDraft(draft.key, { ttl: event.target.value })}
                        />
                        <button
                          type="button"
                          className={`ttl-preset-btn${draft.ttl === "60" ? " active" : ""}`}
                          onClick={() => updateDraft(draft.key, { ttl: "60" })}
                        >
                          1m
                        </button>
                        <button
                          type="button"
                          className={`ttl-preset-btn${draft.ttl === "3600" ? " active" : ""}`}
                          onClick={() => updateDraft(draft.key, { ttl: "3600" })}
                        >
                          1h
                        </button>
                        <button
                          type="button"
                          className={`ttl-preset-btn${draft.ttl === "86400" ? " active" : ""}`}
                          onClick={() => updateDraft(draft.key, { ttl: "86400" })}
                        >
                          1d
                        </button>
                      </div>
                      <small>Recommended values: 60 to 172800 (two days)</small>
                    </label>

                    <label className="workflow-field">
                      <span className="workflow-field-label-row">
                        <span>Routing policy</span>
                        <span className="aws-info-link">Info</span>
                      </span>
                      <select
                        value={draft.routingPolicy}
                        onChange={(event) =>
                          updateDraft(draft.key, { routingPolicy: event.target.value as RoutingPolicy })
                        }
                      >
                        <option value="simple">Simple routing</option>
                        <option value="weighted">Weighted</option>
                        <option value="latency">Latency</option>
                        <option value="failover">Failover</option>
                        <option value="geolocation" disabled>
                          Geolocation (Unavailable in backend)
                        </option>
                        <option value="multivalue" disabled>
                          Multivalue answer (Unavailable in backend)
                        </option>
                      </select>
                    </label>
                  </div>

                  {draft.routingPolicy !== "simple" ? (
                    <div className="record-two-col">
                      {draft.routingPolicy === "weighted" ? (
                        <label className="workflow-field">
                          <span>Weight</span>
                          <small>
                            The weight of each record that has the same name and type determines the proportion of DNS queries that Route 53 will respond to using that record.
                          </small>
                          <input
                            type="number"
                            min="0"
                            max="255"
                            required
                            value={draft.weight}
                            onChange={(event) => updateDraft(draft.key, { weight: event.target.value })}
                          />
                          <small>The weight can be a number between 0 and 255. If you specify 0, Route 53 stops responding to DNS queries using this record.</small>
                        </label>
                      ) : draft.routingPolicy === "latency" ? (
                        <label className="workflow-field">
                          <span>Region</span>
                          <small>Enter the AWS Region that hosts the resource specified in Value.</small>
                          <input
                            required
                            maxLength={32}
                            value={draft.region}
                            onChange={(event) => updateDraft(draft.key, { region: event.target.value })}
                            placeholder="us-east-1"
                          />
                        </label>
                      ) : (
                        <label className="workflow-field">
                          <span>Failover record type</span>
                          <small>Specify whether this record is for a primary or secondary failover resource.</small>
                          <select
                            value={draft.failoverRole}
                            onChange={(event) =>
                              updateDraft(draft.key, { failoverRole: event.target.value as FailoverRole })
                            }
                          >
                            <option value="primary">Primary</option>
                            <option value="secondary">Secondary</option>
                          </select>
                        </label>
                      )}

                      <label className="workflow-field">
                        <span className="workflow-field-label-row">
                          <span>
                            Health check ID <span className="field-optional-italic">- optional</span>
                          </span>
                          <span className="aws-info-link">Info</span>
                        </span>
                        <div className="health-check-input-row">
                          <input disabled placeholder="Choose health check (Unavailable in backend)" value="" readOnly />
                          <button type="button" className="ttl-preset-btn" disabled title="Unavailable">
                            ↻
                          </button>
                        </div>
                        <small>Health check association is not supported by the current backend API.</small>
                      </label>
                    </div>
                  ) : null}

                  {draft.routingPolicy !== "simple" ? (
                    <div className="record-two-col">
                      <label className="workflow-field">
                        <span className="workflow-field-label-row">
                          <span>Record ID</span>
                          <span className="aws-info-link">Info</span>
                        </span>
                        <input
                          required
                          maxLength={128}
                          value={draft.setIdentifier}
                          onChange={(event) => updateDraft(draft.key, { setIdentifier: event.target.value })}
                          placeholder="US West load balancer"
                        />
                        <small>Unique identifier that distinguishes this record from other records with the same name and type.</small>
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {index === drafts.length - 1 ? (
                <div className="add-record-row">
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={busy || drafts.length >= 100}
                    onClick={() => setDrafts((current) => [...current, newDraft()])}
                  >
                    Add another record
                  </button>
                </div>
              ) : null}
            </section>
          ))}

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <footer className="workflow-form-actions">
            <Link className="form-cancel-link" href={`/hosted-zones/${encodeURIComponent(zoneId)}`}>
              Cancel
            </Link>
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create records"}
            </button>
          </footer>
        </form>
      )}
    </>
  );
}
