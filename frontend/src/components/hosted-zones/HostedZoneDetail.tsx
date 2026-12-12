"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { DataTable, type DataColumn, type DataFilter } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import {
  bulkDeleteDnsRecords,
  deleteDnsRecord,
  importBindRecords,
  listDnsRecords,
  updateDnsRecord,
  DNS_RECORD_TYPES,
  ROUTING_POLICIES,
  type DnsRecord,
  type DnsRecordInput,
  type DnsRecordType,
  type FailoverRole,
  type RoutingPolicy,
} from "@/lib/api/dns-records";
import {
  deleteHostedZone,
  exportHostedZone,
  getHostedZone,
  updateHostedZone,
  type HostedZone,
} from "@/lib/api/hosted-zones";

type RecordDialogMode =
  | "edit"
  | "delete"
  | "bulk-delete"
  | "edit-zone"
  | "delete-zone"
  | "test-record"
  | "query-logging"
  | "settings-info";

type DetailTab = "records" | "dnssec" | "tags";

interface RecordForm {
  name: string;
  type: DnsRecordType;
  ttl: string;
  values: string;
  routingPolicy: RoutingPolicy;
  setIdentifier: string;
  weight: string;
  region: string;
  failoverRole: FailoverRole;
}

const valueHint: Record<DnsRecordType, string> = {
  A: "IPv4 address, one per line (for example, 192.0.2.1)",
  AAAA: "IPv6 address, one per line",
  CNAME: "Canonical domain name, one per line (for example, app.example.net.)",
  TXT: "Text value, one per line",
  MX: "Priority and mail server separated by a Tab, one per line (for example, 10<Tab>mail.example.com.)",
  NS: "Name server, one per line",
  PTR: "Target domain name, one per line",
  SRV: "Priority, weight, port, target separated by Tabs, one value per line",
  CAA: "Flags, tag, value separated by Tabs (for example, 0<Tab>issue<Tab>letsencrypt.org)",
  SOA: "Primary name server, responsible name, serial, refresh, retry, expire, minimum (separated by Tabs)",
};

function serializeValues(record: DnsRecord) {
  return record.values
    .map((value) => {
      if (record.type === "MX") return `${value.priority}\t${value.exchange}`;
      if (record.type === "SRV") return `${value.priority}\t${value.weight}\t${value.port}\t${value.target}`;
      if (record.type === "CAA") return `${value.flags}\t${value.tag}\t${value.value}`;
      if (record.type === "SOA")
        return `${value.mname}\t${value.rname}\t${value.serial}\t${value.refresh}\t${value.retry}\t${value.expire}\t${value.minimum}`;
      return String(value.value);
    })
    .join("\n");
}

function formatValueLines(record: DnsRecord): string[] {
  return record.values.map((value) => {
    if (record.type === "SOA") {
      return `${value.mname} ${value.rname} ${value.serial} ${value.refresh} ${value.retry} ${value.expire} ${value.minimum}`;
    }
    return Object.values(value).join(" ");
  });
}

function parseValues(type: DnsRecordType, text: string): DnsRecordInput["values"] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) throw new Error("Add at least one record value.");
  return lines.map((line): Record<string, string | number> => {
    if (["MX", "SRV", "CAA", "SOA"].includes(type)) {
      const parts = line.split("\t").map((part) => part.trim());
      const parseInteger = (value: string | undefined, label: string) => {
        if (!value || !/^\d+$/.test(value)) {
          throw new Error(`${label} must be a whole number. Separate fields with the Tab key.`);
        }
        return Number(value);
      };
      if (type === "MX") {
        if (parts.length !== 2 || !parts[1]) {
          throw new Error("Each MX value needs priority and exchange, separated with a Tab.");
        }
        return { priority: parseInteger(parts[0], "Priority"), exchange: parts[1] };
      }
      if (type === "SRV") {
        if (parts.length !== 4 || !parts[3]) {
          throw new Error("Each SRV value needs priority, weight, port, and target, separated with Tabs.");
        }
        return {
          priority: parseInteger(parts[0], "Priority"),
          weight: parseInteger(parts[1], "Weight"),
          port: parseInteger(parts[2], "Port"),
          target: parts[3],
        };
      }
      if (type === "SOA") {
        if (parts.length !== 7 || !parts[0] || !parts[1]) {
          throw new Error("SOA needs primary server, responsible name, serial, refresh, retry, expire, and minimum separated with Tabs.");
        }
        return {
          mname: parts[0],
          rname: parts[1],
          serial: parseInteger(parts[2], "Serial"),
          refresh: parseInteger(parts[3], "Refresh"),
          retry: parseInteger(parts[4], "Retry"),
          expire: parseInteger(parts[5], "Expire"),
          minimum: parseInteger(parts[6], "Minimum"),
        };
      }
      if (parts.length !== 3 || !parts[1] || !parts[2]) {
        throw new Error("Each CAA value needs flags, tag, and value, separated with Tabs.");
      }
      return { flags: parseInteger(parts[0], "Flags"), tag: parts[1], value: parts[2] };
    }
    return { value: line };
  });
}

export function HostedZoneDetail({ zoneId }: { zoneId: string }) {
  const router = useRouter();
  const { notify } = useToast();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<DetailTab>("records");
  const [dialog, setDialog] = useState<{ mode: RecordDialogMode; record?: DnsRecord } | null>(null);
  const [form, setForm] = useState<RecordForm>({
    name: "",
    type: "A",
    ttl: "300",
    values: "",
    routingPolicy: "simple",
    setIdentifier: "",
    weight: "128",
    region: "",
    failoverRole: "primary",
  });
  const [zoneEditForm, setZoneEditForm] = useState<{ name: string; zone_type: "public" | "private"; description: string }>({
    name: "",
    zone_type: "public",
    description: "",
  });
  const [testQueryName, setTestQueryName] = useState("");
  const [testQueryType, setTestQueryType] = useState<DnsRecordType>("A");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [zoneResult, recordResults] = await Promise.all([getHostedZone(zoneId), listDnsRecords(zoneId)]);
      setZone(zoneResult);
      setRecords(recordResults);
      setSelectedRecordIds((current) => current.filter((id) => recordResults.some((record) => record.id === id)));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not load this hosted zone.");
    } finally {
      setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    let active = true;
    Promise.all([getHostedZone(zoneId), listDnsRecords(zoneId)])
      .then(([zoneResult, recordResults]) => {
        if (active) {
          setZone(zoneResult);
          setRecords(recordResults);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this hosted zone.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [zoneId]);

  const nameServers = useMemo(() => {
    const nsRecord = records.find((record) => record.type === "NS" && record.system_generated) ?? records.find((record) => record.type === "NS");
    return nsRecord ? nsRecord.values.map((item) => String(item.value ?? "")).filter(Boolean) : [];
  }, [records]);

  const selectedRecords = useMemo(
    () => records.filter((record) => selectedRecordIds.includes(record.id) && !record.system_generated),
    [records, selectedRecordIds],
  );
  const singleSelectedRecord = selectedRecords.length === 1 ? selectedRecords[0] : undefined;

  const openDialog = useCallback(
    (mode: RecordDialogMode, record?: DnsRecord) => {
      setFormError("");
      if (mode === "edit-zone" && zone) {
        setZoneEditForm({ name: zone.name, zone_type: zone.zone_type, description: zone.description ?? "" });
      }
      if (mode === "test-record" && zone) {
        setTestQueryName("");
        setTestQueryType("A");
      }
      setForm(
        record
          ? {
              name:
                record.name === zone?.name
                  ? "@"
                  : record.name.endsWith(`.${zone?.name}`)
                    ? record.name.slice(0, -zone!.name.length - 1)
                    : record.name,
              type: record.type,
              ttl: String(record.ttl),
              values: serializeValues(record),
              routingPolicy: record.routing_policy,
              setIdentifier: record.set_identifier ?? "",
              weight: String(record.weight ?? 128),
              region: record.region ?? "",
              failoverRole: record.failover_role ?? "primary",
            }
          : {
              name: "",
              type: "A",
              ttl: "300",
              values: "",
              routingPolicy: "simple",
              setIdentifier: "",
              weight: "128",
              region: "",
              failoverRole: "primary",
            },
      );
      setDialog({ mode, record });
    },
    [zone],
  );

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const input: DnsRecordInput = {
        name: form.name.trim() || "@",
        type: form.type,
        ttl: Number(form.ttl),
        values: parseValues(form.type, form.values),
        routing_policy: form.routingPolicy,
        set_identifier: form.routingPolicy === "simple" ? null : form.setIdentifier.trim(),
        weight: form.routingPolicy === "weighted" ? Number(form.weight) : null,
        region: form.routingPolicy === "latency" ? form.region.trim() : null,
        failover_role: form.routingPolicy === "failover" ? form.failoverRole : null,
      };
      if (!Number.isInteger(input.ttl) || input.ttl < 1 || input.ttl > 2147483647) {
        throw new Error("TTL must be a whole number greater than zero.");
      }
      if (form.routingPolicy !== "simple" && !form.setIdentifier.trim()) {
        throw new Error("Record ID (Set identifier) is required for non-simple routing.");
      }
      if (
        form.routingPolicy === "weighted" &&
        (!Number.isInteger(Number(input.weight)) || Number(input.weight) < 0 || Number(input.weight) > 255)
      ) {
        throw new Error("Weight must be a whole number from 0 to 255.");
      }
      if (form.routingPolicy === "latency" && !/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/i.test(form.region.trim())) {
        throw new Error("Enter an AWS region such as us-east-1.");
      }
      if (!dialog?.record) return;
      await updateDnsRecord(zoneId, dialog.record.id, input);
      setDialog(null);
      await refresh();
      notify({ title: "Record updated" });
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Unable to save the record.");
    } finally {
      setBusy(false);
    }
  }

  async function saveHostedZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!zone) return;
    setBusy(true);
    setFormError("");
    try {
      await updateHostedZone(zone.id, {
        name: zoneEditForm.name.trim(),
        zone_type: zoneEditForm.zone_type,
        description: zoneEditForm.description.trim() || null,
      });
      setDialog(null);
      await refresh();
      notify({ title: "Hosted zone updated" });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to save the hosted zone.");
    } finally {
      setBusy(false);
    }
  }

  async function removeHostedZone() {
    if (!zone) return;
    setBusy(true);
    setFormError("");
    try {
      await deleteHostedZone(zone.id);
      setDialog(null);
      notify({ title: "Hosted zone deleted", message: zone.name });
      router.push("/hosted-zones");
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the hosted zone.");
    } finally {
      setBusy(false);
    }
  }

  async function removeRecord() {
    if (!dialog?.record) return;
    setBusy(true);
    setFormError("");
    try {
      await deleteDnsRecord(zoneId, dialog.record.id);
      setDialog(null);
      await refresh();
      notify({ title: "Record deleted", message: `${dialog.record.name} ${dialog.record.type}` });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the record.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSelectedRecords() {
    if (!selectedRecordIds.length) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await bulkDeleteDnsRecords(zoneId, selectedRecordIds);
      setSelectedRecordIds([]);
      setDialog(null);
      await refresh();
      notify({
        title: "DNS records deleted",
        message: `${result.deleted_count} record${result.deleted_count === 1 ? "" : "s"} removed.`,
      });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the selected DNS records.");
    } finally {
      setBusy(false);
    }
  }

  async function importBindFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      if (file.size > 1_000_000) throw new Error("BIND zone files must be 1 MB or smaller.");
      const imported = await importBindRecords(zoneId, await file.text());
      await refresh();
      notify({ title: "BIND zone file imported", message: `${imported.length} DNS record sets added.` });
    } catch (cause) {
      notify({
        title: "BIND import failed",
        message: cause instanceof Error ? cause.message : "Could not import this zone file.",
        tone: "error",
      });
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  }

  async function exportZone(format: "json" | "bind") {
    setExportOpen(false);
    try {
      await exportHostedZone(zoneId, format);
      notify({ title: `Hosted zone exported as ${format.toUpperCase()}` });
    } catch (cause) {
      notify({
        title: "Export failed",
        message: cause instanceof Error ? cause.message : "Could not export this hosted zone.",
        tone: "error",
      });
    }
  }

  const testMatches = useMemo(() => {
    if (!zone) return [];
    const normalizedZone = zone.name.replace(/\.$/, "").toLowerCase();
    const raw = testQueryName.trim().toLowerCase().replace(/\.$/, "");
    const targetFqdn = !raw || raw === "@" ? `${normalizedZone}.` : raw.endsWith(normalizedZone) ? `${raw}.` : `${raw}.${normalizedZone}.`;
    return records.filter((record) => record.name.toLowerCase() === targetFqdn && record.type === testQueryType);
  }, [records, testQueryName, testQueryType, zone]);

  type RecordRow = DnsRecord & { alias_flag: string };

  const tableRows = useMemo<RecordRow[]>(
    () => records.map((record) => ({ ...record, alias_flag: "No" })),
    [records],
  );

  const columns = useMemo<DataColumn<RecordRow>[]>(
    () => [
      {
        key: "name",
        header: "Record name",
        sortValue: (record) => record.name,
        render: (record) => (
          <span>
            <span className="mono-text">{record.name}</span>
            {record.system_generated ? <span className="system-record-badge">Zone managed</span> : null}
          </span>
        ),
      },
      {
        key: "type",
        header: "Type",
        sortValue: (record) => record.type,
        render: (record) => record.type,
      },
      {
        key: "routing_policy",
        header: "Routing policy",
        sortValue: (record) => record.routing_policy,
        render: (record) => (
          <span title={record.set_identifier ?? undefined}>
            {record.routing_policy === "simple"
              ? "Simple"
              : `${record.routing_policy[0].toUpperCase()}${record.routing_policy.slice(1)} (${record.set_identifier})`}
            {record.routing_policy === "weighted"
              ? ` · weight ${record.weight}`
              : record.routing_policy === "latency"
                ? ` · ${record.region}`
                : record.routing_policy === "failover"
                  ? ` · ${record.failover_role}`
                  : ""}
          </span>
        ),
      },
      {
        key: "alias_flag",
        header: "Alias",
        sortValue: () => "No",
        render: () => "No",
      },
      {
        key: "values",
        header: "Value/Route traffic to",
        render: (record) => (
          <div className="record-values-stack">
            {formatValueLines(record).map((line, idx) => (
              <span className="record-values-line" key={idx} title={line}>
                {line}
              </span>
            ))}
          </div>
        ),
      },
      {
        key: "ttl",
        header: "TTL (seconds)",
        sortValue: (record) => record.ttl,
        render: (record) => record.ttl.toLocaleString(),
      },
      {
        key: "actions",
        header: "Actions",
        render: (record) =>
          record.system_generated ? (
            <span className="muted-text">Managed</span>
          ) : (
            <div className="row-actions">
              <button className="text-button" type="button" onClick={() => openDialog("edit", record)}>
                Edit
              </button>
              <button className="text-button danger-text" type="button" onClick={() => openDialog("delete", record)}>
                Delete
              </button>
            </div>
          ),
      },
    ],
    [openDialog],
  );

  const filters: DataFilter<RecordRow>[] = [
    { key: "type", label: "Type", options: DNS_RECORD_TYPES.map((type) => ({ label: type, value: type })) },
    {
      key: "routing_policy",
      label: "Routing policy",
      options: ROUTING_POLICIES.map((policy) => ({
        label: `${policy[0].toUpperCase()}${policy.slice(1)}`,
        value: policy,
      })),
    },
    { key: "alias_flag", label: "Alias", options: [{ label: "No", value: "No" }] },
  ];

  const formMode = dialog?.mode === "edit";

  return (
    <>
      {error ? (
        <section className="console-panel inline-error" role="alert" style={{ margin: "0 0 16px" }}>
          <strong>Could not load hosted zone</strong>
          <p>{error}</p>
          <button className="secondary-button" type="button" onClick={() => void refresh()}>
            Retry
          </button>
        </section>
      ) : null}

      {zone ? (
        <>
          <header className="zone-detail-hero">
            <div className="zone-detail-title-group">
              <span className={`zone-type-badge${zone.zone_type === "private" ? " private" : ""}`}>
                {zone.zone_type === "public" ? "Public" : "Private"}
              </span>
              <h1>{zone.name}</h1>
              <button type="button" className="aws-info-link" onClick={() => setDetailsOpen(true)}>
                Info
              </button>
            </div>
            <div className="zone-detail-hero-actions">
              <button className="secondary-button" type="button" onClick={() => openDialog("delete-zone")}>
                Delete zone
              </button>
              <button className="secondary-button" type="button" onClick={() => openDialog("test-record")}>
                Test record
              </button>
              <button className="secondary-button" type="button" onClick={() => openDialog("query-logging")}>
                Configure query logging
              </button>
            </div>
          </header>

          <section className="console-panel zone-summary-panel">
            <div className="zone-summary-toggle-header">
              <button
                type="button"
                className="zone-summary-toggle-btn"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((open) => !open)}
              >
                <span style={{ fontSize: 11 }}>{detailsOpen ? "▼" : "▶"}</span>
                <span>Hosted zone details</span>
              </button>
              <button className="secondary-button" type="button" onClick={() => openDialog("edit-zone")}>
                Edit hosted zone
              </button>
            </div>

            {detailsOpen ? (
              <dl className="zone-summary-grid">
                <div>
                  <dt>Hosted zone ID</dt>
                  <dd className="mono-text">{zone.id}</dd>
                </div>
                <div>
                  <dt>Record count</dt>
                  <dd>{records.length}</dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{zone.zone_type === "public" ? "Public hosted zone" : "Private hosted zone"}</dd>
                </div>
                <div>
                  <dt>Description</dt>
                  <dd>{zone.description || "—"}</dd>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <dt>Name servers</dt>
                  <dd>
                    {nameServers.length ? (
                      <div className="ns-list">
                        {nameServers.map((ns) => (
                          <span key={ns}>{ns}</span>
                        ))}
                      </div>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>
            ) : null}
          </section>

          <div className="aws-tabs" role="tablist" aria-label="Hosted zone sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "records"}
              className={`aws-tab-btn${activeTab === "records" ? " active" : ""}`}
              onClick={() => setActiveTab("records")}
            >
              Records ({records.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "dnssec"}
              className={`aws-tab-btn${activeTab === "dnssec" ? " active" : ""}`}
              onClick={() => setActiveTab("dnssec")}
            >
              DNSSEC signing
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "tags"}
              className={`aws-tab-btn${activeTab === "tags" ? " active" : ""}`}
              onClick={() => setActiveTab("tags")}
            >
              Hosted zone tags (0)
            </button>
          </div>

          {activeTab === "records" ? (
            <section className="console-panel records-panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    <span>Records ({records.length})</span>
                    <button type="button" className="aws-info-link" onClick={() => openDialog("settings-info")}>
                      Info
                    </button>
                  </h2>
                  <p>
                    Automatic mode is the current search behavior optimized for best filter results.{" "}
                    <button type="button" className="aws-info-link" onClick={() => openDialog("settings-info")}>
                      To change modes go to settings.
                    </button>
                  </p>
                </div>
                <div className="record-toolbar-actions">
                  <input
                    ref={fileInputRef}
                    className="visually-hidden"
                    type="file"
                    accept=".zone,.bind,.txt,text/plain"
                    onChange={(event) => void importBindFile(event)}
                  />
                  <button
                    className="secondary-button refresh-button"
                    type="button"
                    aria-label="Refresh records"
                    title="Refresh"
                    onClick={() => void refresh()}
                  >
                    ↻
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={!singleSelectedRecord}
                    onClick={() => {
                      if (singleSelectedRecord) openDialog("edit", singleSelectedRecord);
                    }}
                  >
                    Edit record
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={selectedRecords.length === 0}
                    onClick={() => {
                      if (selectedRecords.length === 1) openDialog("delete", selectedRecords[0]);
                      else if (selectedRecords.length > 1) {
                        setFormError("");
                        setDialog({ mode: "bulk-delete" });
                      }
                    }}
                  >
                    Delete record{selectedRecords.length > 1 ? ` (${selectedRecords.length})` : ""}
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={importing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {importing ? "Importing…" : "Import zone file"}
                  </button>
                  <div className="header-dropdown-wrap">
                    <button
                      className="secondary-button"
                      type="button"
                      aria-expanded={exportOpen}
                      onClick={() => setExportOpen((open) => !open)}
                    >
                      Export ▾
                    </button>
                    {exportOpen ? (
                      <div className="header-popover" role="menu" style={{ minWidth: 160 }}>
                        <button className="header-popover-item" type="button" onClick={() => void exportZone("bind")}>
                          Export BIND zone
                        </button>
                        <button className="header-popover-item" type="button" onClick={() => void exportZone("json")}>
                          Export JSON
                        </button>
                      </div>
                    ) : null}
                  </div>
                  <Link className="primary-button" href={`/hosted-zones/${encodeURIComponent(zoneId)}/records/new`}>
                    Create record
                  </Link>
                </div>
              </div>

              {loading ? (
                <p className="loading-message" role="status">
                  Loading records…
                </p>
              ) : (
                <DataTable
                  ariaLabel="DNS records"
                  rows={tableRows}
                  columns={columns}
                  rowKey={(record) => record.id}
                  isSelectable={(record) => !record.system_generated}
                  searchText={(record) =>
                    `${record.name} ${record.type} ${record.routing_policy} ${record.set_identifier ?? ""} ${record.region ?? ""} ${record.failover_role ?? ""} ${JSON.stringify(record.values)}`
                  }
                  searchPlaceholder="Filter records by property or value"
                  filters={filters}
                  emptyTitle="No records found"
                  emptyDescription="Create a DNS record or import a BIND zone file to define how traffic is routed for this domain."
                  selection={{ selectedIds: selectedRecordIds, onChange: setSelectedRecordIds }}
                />
              )}
            </section>
          ) : activeTab === "dnssec" ? (
            <section className="console-panel" style={{ padding: 20 }}>
              <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>DNSSEC signing</h2>
              <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
                Signing status: <strong>Not signing</strong>
              </p>
              <div className="aws-info-banner">
                <span className="aws-info-banner-icon" aria-hidden="true">i</span>
                <div>
                  DNSSEC key-signing keys (KSK) and chain-of-trust signing are not supported by the current backend API.
                </div>
              </div>
            </section>
          ) : (
            <section className="console-panel" style={{ padding: 20 }}>
              <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>Hosted zone tags (0)</h2>
              <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
                No tags are associated with {zone.name}.
              </p>
              <div className="aws-info-banner">
                <span className="aws-info-banner-icon" aria-hidden="true">i</span>
                <div>
                  Hosted zone tagging is not persisted by the current backend API.
                </div>
              </div>
            </section>
          )}
        </>
      ) : loading ? (
        <section className="console-panel">
          <p className="loading-message" role="status">
            Loading hosted zone…
          </p>
        </section>
      ) : null}

      <Modal
        open={Boolean(dialog)}
        variant={dialog?.mode === "edit" || dialog?.mode === "test-record" ? "side-panel" : "dialog"}
        title={
          dialog?.mode === "edit"
            ? "Edit record"
            : dialog?.mode === "edit-zone"
              ? "Edit hosted zone"
              : dialog?.mode === "delete-zone"
                ? "Delete hosted zone"
                : dialog?.mode === "test-record"
                  ? "Test record"
                  : dialog?.mode === "query-logging"
                    ? "Configure query logging"
                    : dialog?.mode === "settings-info"
                      ? "Search behavior"
                      : dialog?.mode === "bulk-delete"
                        ? "Delete selected records"
                        : "Delete record"
        }
        description={
          formMode
            ? "Update this DNS record set."
            : dialog?.mode === "test-record"
              ? `Simulate DNS lookup against persisted records in ${zone?.name ?? "this hosted zone"}.`
              : undefined
        }
        onClose={() => {
          if (!busy) setDialog(null);
        }}
        footer={
          formMode ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="primary-button" type="submit" form="dns-record-form" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          ) : dialog?.mode === "edit-zone" ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="primary-button" type="submit" form="zone-edit-form" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          ) : dialog?.mode === "delete-zone" ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeHostedZone()}>
                {busy ? "Deleting…" : "Delete"}
              </button>
            </>
          ) : dialog?.mode === "bulk-delete" ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button
                className="primary-button danger-button"
                type="button"
                disabled={busy}
                onClick={() => void removeSelectedRecords()}
              >
                {busy ? "Deleting…" : `Delete ${selectedRecordIds.length} records`}
              </button>
            </>
          ) : dialog?.mode === "delete" ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeRecord()}>
                {busy ? "Deleting…" : "Delete"}
              </button>
            </>
          ) : (
            <button className="secondary-button" type="button" onClick={() => setDialog(null)}>
              Close
            </button>
          )
        }
      >
        {formMode ? (
          <form id="dns-record-form" className="zone-form" onSubmit={saveRecord}>
            <label>
              Record name
              <input
                value={form.name}
                placeholder="www or @ for the zone apex"
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              />
              <small>Use a relative name such as www, or @ for {zone?.name}.</small>
            </label>
            <div className="record-form-row">
              <label>
                Record type
                <select
                  value={form.type}
                  onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as DnsRecordType }))}
                >
                  {DNS_RECORD_TYPES.map((type) => (
                    <option key={type} value={type} disabled={type === "SOA"}>
                      {type === "SOA" ? "SOA (managed)" : type}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                TTL (seconds)
                <input
                  type="number"
                  min="1"
                  max="2147483647"
                  required
                  value={form.ttl}
                  onChange={(event) => setForm((current) => ({ ...current, ttl: event.target.value }))}
                />
              </label>
            </div>
            <label>
              Routing policy
              <select
                value={form.routingPolicy}
                onChange={(event) => setForm((current) => ({ ...current, routingPolicy: event.target.value as RoutingPolicy }))}
              >
                {ROUTING_POLICIES.map((policy) => (
                  <option key={policy} value={policy}>
                    {policy === "simple" ? "Simple routing" : `${policy[0].toUpperCase()}${policy.slice(1)}`}
                  </option>
                ))}
              </select>
            </label>
            {form.routingPolicy !== "simple" ? (
              <label>
                Record ID (Set identifier)
                <input
                  required
                  maxLength={128}
                  value={form.setIdentifier}
                  onChange={(event) => setForm((current) => ({ ...current, setIdentifier: event.target.value }))}
                  placeholder="e.g. us-east-primary"
                />
              </label>
            ) : null}
            {form.routingPolicy === "weighted" ? (
              <label>
                Weight
                <input
                  type="number"
                  min="0"
                  max="255"
                  required
                  value={form.weight}
                  onChange={(event) => setForm((current) => ({ ...current, weight: event.target.value }))}
                />
                <small>Allowed range: 0–255.</small>
              </label>
            ) : null}
            {form.routingPolicy === "latency" ? (
              <label>
                Region
                <input
                  required
                  maxLength={32}
                  value={form.region}
                  onChange={(event) => setForm((current) => ({ ...current, region: event.target.value }))}
                  placeholder="us-east-1"
                />
                <small>Enter the AWS region serving this endpoint.</small>
              </label>
            ) : null}
            {form.routingPolicy === "failover" ? (
              <label>
                Failover record type
                <select
                  value={form.failoverRole}
                  onChange={(event) => setForm((current) => ({ ...current, failoverRole: event.target.value as FailoverRole }))}
                >
                  <option value="primary">Primary</option>
                  <option value="secondary">Secondary</option>
                </select>
              </label>
            ) : null}
            <label>
              Value
              <textarea
                required
                rows={5}
                value={form.values}
                onChange={(event) => setForm((current) => ({ ...current, values: event.target.value }))}
              />
              <small>{valueHint[form.type]}</small>
            </label>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </form>
        ) : dialog?.mode === "edit-zone" ? (
          <form id="zone-edit-form" className="zone-form" onSubmit={saveHostedZone}>
            <label>
              Domain name
              <input
                required
                maxLength={254}
                value={zoneEditForm.name}
                onChange={(event) => setZoneEditForm((current) => ({ ...current, name: event.target.value }))}
              />
              <small>Renaming is only allowed when the zone has no user-created records.</small>
            </label>
            <label>
              Type
              <select
                value={zoneEditForm.zone_type}
                onChange={(event) =>
                  setZoneEditForm((current) => ({ ...current, zone_type: event.target.value as "public" | "private" }))
                }
              >
                <option value="public">Public hosted zone</option>
                <option value="private">Private hosted zone</option>
              </select>
            </label>
            <label>
              Description <span className="field-optional">(optional)</span>
              <textarea
                maxLength={256}
                rows={3}
                value={zoneEditForm.description}
                onChange={(event) => setZoneEditForm((current) => ({ ...current, description: event.target.value }))}
              />
            </label>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </form>
        ) : dialog?.mode === "delete-zone" && zone ? (
          <div className="delete-confirmation">
            <p>
              Delete hosted zone <strong>{zone.name}</strong>?
            </p>
            <p>
              Delete any customer-created DNS records before deleting this hosted zone. System-generated NS and SOA records are removed with the zone.
            </p>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
        ) : dialog?.mode === "test-record" && zone ? (
          <div className="zone-form">
            <label>
              Record name
              <div className="record-name-control">
                <input
                  placeholder="www or @"
                  value={testQueryName}
                  onChange={(event) => setTestQueryName(event.target.value)}
                />
                <span>.{zone.name}</span>
              </div>
            </label>
            <label>
              Record type
              <select value={testQueryType} onChange={(event) => setTestQueryType(event.target.value as DnsRecordType)}>
                {DNS_RECORD_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <div style={{ padding: 12, borderRadius: 8, background: "#fafafa", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                Persisted records matching query ({testMatches.length})
              </div>
              {testMatches.length === 0 ? (
                <p className="muted-text" style={{ margin: 0 }}>
                  NOERROR / NXDOMAIN (0 matching {testQueryType} records found in persisted zone state).
                </p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
                  {testMatches.map((match) => (
                    <li key={match.id} style={{ marginBottom: 6 }}>
                      <strong className="mono-text">{match.name}</strong> ({match.routing_policy}, TTL {match.ttl}s):{" "}
                      <span className="mono-text">{formatValueLines(match).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : dialog?.mode === "query-logging" ? (
          <div className="aws-info-banner">
            <span className="aws-info-banner-icon" aria-hidden="true">i</span>
            <div>
              Configuring CloudWatch Logs query logging for a hosted zone is not supported by the current backend API.
            </div>
          </div>
        ) : dialog?.mode === "settings-info" ? (
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            Automatic mode filters DNS records client-side across record name, type, routing policy, and value.
          </p>
        ) : dialog?.mode === "bulk-delete" ? (
          <div className="delete-confirmation">
            <p>Delete {selectedRecordIds.length} selected DNS records?</p>
            <p>The records will be permanently removed from {zone?.name}.</p>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
        ) : dialog?.record ? (
          <div className="delete-confirmation">
            <p>
              Delete the <strong>{dialog.record.type}</strong> record for <strong>{dialog.record.name}</strong>?
            </p>
            <p>This record will be permanently removed from {zone?.name}.</p>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
