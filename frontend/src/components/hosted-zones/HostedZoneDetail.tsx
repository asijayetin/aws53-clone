"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { DataTable, type DataColumn, type DataFilter } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import { bulkDeleteDnsRecords, deleteDnsRecord, importBindRecords, listDnsRecords, updateDnsRecord, DNS_RECORD_TYPES, ROUTING_POLICIES, type DnsRecord, type DnsRecordInput, type DnsRecordType, type FailoverRole, type RoutingPolicy } from "@/lib/api/dns-records";
import { exportHostedZone, getHostedZone, type HostedZone } from "@/lib/api/hosted-zones";

type RecordDialogMode = "edit" | "delete" | "bulk-delete";
interface RecordForm { name: string; type: DnsRecordType; ttl: string; values: string; routingPolicy: RoutingPolicy; setIdentifier: string; weight: string; region: string; failoverRole: FailoverRole }
const valueHint: Record<DnsRecordType, string> = {
  A: "IPv4 address, one per line (for example, 192.0.2.1)", AAAA: "IPv6 address, one per line",
  CNAME: "Canonical domain name, one per line (for example, app.example.net.)", TXT: "Text value, one per line",
  MX: "Priority and mail server separated by a Tab, one per line (for example, 10<Tab>mail.example.com.)",
  NS: "Name server, one per line", PTR: "Target domain name, one per line",
  SRV: "Priority, weight, port, target separated by Tabs, one value per line",
  CAA: "Flags, tag, value separated by Tabs (for example, 0<Tab>issue<Tab>letsencrypt.org)",
  SOA: "Primary name server, responsible name, serial, refresh, retry, expire, minimum (separated by Tabs)",
};

function serializeValues(record: DnsRecord) {
  return record.values.map((value) => {
    if (record.type === "MX") return `${value.priority}\t${value.exchange}`;
    if (record.type === "SRV") return `${value.priority}\t${value.weight}\t${value.port}\t${value.target}`;
    if (record.type === "CAA") return `${value.flags}\t${value.tag}\t${value.value}`;
    if (record.type === "SOA") return `${value.mname}\t${value.rname}\t${value.serial}\t${value.refresh}\t${value.retry}\t${value.expire}\t${value.minimum}`;
    return String(value.value);
  }).join("\n");
}

function parseValues(type: DnsRecordType, text: string): DnsRecordInput["values"] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Add at least one record value.");
  return lines.map((line): Record<string, string | number> => {
    if (["MX", "SRV", "CAA", "SOA"].includes(type)) {
      const parts = line.split("\t").map((part) => part.trim());
      const parseInteger = (value: string | undefined, label: string) => {
        if (!value || !/^\d+$/.test(value)) throw new Error(`${label} must be a whole number. Separate fields with the Tab key.`);
        return Number(value);
      };
      if (type === "MX") {
        if (parts.length !== 2 || !parts[1]) throw new Error("Each MX value needs priority and exchange, separated with a Tab.");
        return { priority: parseInteger(parts[0], "Priority"), exchange: parts[1] };
      }
      if (type === "SRV") {
        if (parts.length !== 4 || !parts[3]) throw new Error("Each SRV value needs priority, weight, port, and target, separated with Tabs.");
        return { priority: parseInteger(parts[0], "Priority"), weight: parseInteger(parts[1], "Weight"), port: parseInteger(parts[2], "Port"), target: parts[3] };
      }
      if (type === "SOA") {
        if (parts.length !== 7 || !parts[0] || !parts[1]) throw new Error("SOA needs primary server, responsible name, serial, refresh, retry, expire, and minimum separated with Tabs.");
        return { mname: parts[0], rname: parts[1], serial: parseInteger(parts[2], "Serial"), refresh: parseInteger(parts[3], "Refresh"), retry: parseInteger(parts[4], "Retry"), expire: parseInteger(parts[5], "Expire"), minimum: parseInteger(parts[6], "Minimum") };
      }
      if (parts.length !== 3 || !parts[1] || !parts[2]) throw new Error("Each CAA value needs flags, tag, and value, separated with Tabs.");
      return { flags: parseInteger(parts[0], "Flags"), tag: parts[1], value: parts[2] };
    }
    return { value: line };
  });
}

export function HostedZoneDetail({ zoneId }: { zoneId: string }) {
  const { notify } = useToast();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ mode: RecordDialogMode; record?: DnsRecord } | null>(null);
  const [form, setForm] = useState<RecordForm>({ name: "", type: "A", ttl: "300", values: "", routingPolicy: "simple", setIdentifier: "", weight: "128", region: "", failoverRole: "primary" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [zoneResult, recordResults] = await Promise.all([getHostedZone(zoneId), listDnsRecords(zoneId)]);
      setZone(zoneResult); setRecords(recordResults);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not load this hosted zone."); }
    finally { setLoading(false); }
  }, [zoneId]);

  useEffect(() => {
    let active = true;
    Promise.all([getHostedZone(zoneId), listDnsRecords(zoneId)]).then(([zoneResult, recordResults]) => {
      if (active) { setZone(zoneResult); setRecords(recordResults); }
    }).catch((cause: unknown) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this hosted zone."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [zoneId]);

  const openDialog = useCallback((mode: RecordDialogMode, record?: DnsRecord) => {
    setFormError("");
    setForm(record ? {
      name: record.name === zone?.name ? "@" : record.name.endsWith(`.${zone?.name}`) ? record.name.slice(0, -zone!.name.length - 1) : record.name,
      type: record.type, ttl: String(record.ttl), values: serializeValues(record),
      routingPolicy: record.routing_policy, setIdentifier: record.set_identifier ?? "", weight: String(record.weight ?? 128), region: record.region ?? "", failoverRole: record.failover_role ?? "primary",
    } : { name: "", type: "A", ttl: "300", values: "", routingPolicy: "simple", setIdentifier: "", weight: "128", region: "", failoverRole: "primary" });
    setDialog({ mode, record });
  }, [zone]);

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setFormError("");
    try {
      const input: DnsRecordInput = {
        name: form.name.trim() || "@", type: form.type, ttl: Number(form.ttl), values: parseValues(form.type, form.values),
        routing_policy: form.routingPolicy,
        set_identifier: form.routingPolicy === "simple" ? null : form.setIdentifier.trim(),
        weight: form.routingPolicy === "weighted" ? Number(form.weight) : null,
        region: form.routingPolicy === "latency" ? form.region.trim() : null,
        failover_role: form.routingPolicy === "failover" ? form.failoverRole : null,
      };
      if (!Number.isInteger(input.ttl) || input.ttl < 1 || input.ttl > 2147483647) throw new Error("TTL must be a whole number greater than zero.");
      if (form.routingPolicy !== "simple" && !form.setIdentifier.trim()) throw new Error("Set identifier is required for non-simple routing.");
      if (form.routingPolicy === "weighted" && (!Number.isInteger(Number(input.weight)) || Number(input.weight) < 0 || Number(input.weight) > 255)) throw new Error("Weight must be a whole number from 0 to 255.");
      if (form.routingPolicy === "latency" && !/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/i.test(form.region.trim())) throw new Error("Enter an AWS region such as us-east-1.");
      if (!dialog?.record) return;
      await updateDnsRecord(zoneId, dialog.record.id, input);
      setDialog(null); await refresh();
      notify({ title: "Record updated" });
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "Unable to save the record."); }
    finally { setBusy(false); }
  }

  async function removeRecord() {
    if (!dialog?.record) return;
    setBusy(true); setFormError("");
    try {
      await deleteDnsRecord(zoneId, dialog.record.id); setDialog(null); await refresh();
      notify({ title: "Record deleted", message: `${dialog.record.name} ${dialog.record.type}` });
    } catch (cause) { setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the record."); }
    finally { setBusy(false); }
  }

  async function removeSelectedRecords() {
    if (!selectedRecordIds.length) return;
    setBusy(true); setFormError("");
    try {
      const result = await bulkDeleteDnsRecords(zoneId, selectedRecordIds);
      setSelectedRecordIds([]); setDialog(null);
      await refresh();
      notify({ title: "DNS records deleted", message: `${result.deleted_count} record${result.deleted_count === 1 ? "" : "s"} removed.` });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the selected DNS records.");
    } finally { setBusy(false); }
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
      notify({ title: "BIND import failed", message: cause instanceof Error ? cause.message : "Could not import this zone file.", tone: "error" });
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  }

  async function exportZone(format: "json" | "bind") {
    try {
      await exportHostedZone(zoneId, format);
      notify({ title: `Hosted zone exported as ${format.toUpperCase()}` });
    } catch (cause) {
      notify({ title: "Export failed", message: cause instanceof Error ? cause.message : "Could not export this hosted zone.", tone: "error" });
    }
  }

  const columns = useMemo<DataColumn<DnsRecord>[]>(() => [
    { key: "name", header: "Record name", render: (record) => <span className="mono-text">{record.name}</span> },
    { key: "type", header: "Type", render: (record) => <span>{record.type}{record.system_generated ? <span className="system-record-badge">Zone managed · simulated</span> : null}</span> },
    { key: "routing_policy", header: "Routing policy", render: (record) => <span title={record.set_identifier ?? undefined}>{record.routing_policy === "simple" ? "Simple" : `${record.routing_policy[0].toUpperCase()}${record.routing_policy.slice(1)} · ${record.set_identifier}`}{record.routing_policy === "weighted" ? ` (weight ${record.weight})` : record.routing_policy === "latency" ? ` (${record.region})` : record.routing_policy === "failover" ? ` (${record.failover_role})` : ""}</span> },
    { key: "values", header: "Value", render: (record) => <span className="record-values">{record.values.map((value) => record.type === "SOA" ? `${value.mname} ${value.rname} ${value.serial} ${value.refresh} ${value.retry} ${value.expire} ${value.minimum}` : Object.values(value).join(" ")).join(" · ")}</span> },
    { key: "ttl", header: "TTL (seconds)", render: (record) => record.ttl.toLocaleString() },
    { key: "actions", header: "Actions", render: (record) => record.system_generated ? <span className="muted-text">Managed</span> : <div className="row-actions"><button className="text-button" type="button" onClick={() => openDialog("edit", record)}>Edit</button><button className="text-button danger-text" type="button" onClick={() => openDialog("delete", record)}>Delete</button></div> },
  ], [openDialog]);
  const filters: DataFilter<DnsRecord>[] = [
    { key: "type", label: "Record type", options: DNS_RECORD_TYPES.map((type) => ({ label: type, value: type })) },
    { key: "routing_policy", label: "Routing policy", options: ROUTING_POLICIES.map((policy) => ({ label: `${policy[0].toUpperCase()}${policy.slice(1)}`, value: policy })) },
  ];
  const formMode = dialog?.mode === "edit";

  return <>
    <div className="zone-detail-back"><Link href="/hosted-zones">‹ Hosted zones</Link></div>
    <PageHeader title={zone?.name ?? (loading ? "Loading hosted zone…" : "Hosted zone")} description="Review and manage the DNS records in this hosted zone." />
    {error ? <section className="console-panel inline-error" role="alert"><strong>Could not load hosted zone</strong><p>{error}</p><button className="secondary-button" type="button" onClick={() => void refresh()}>Retry</button></section> : null}
    {zone ? <>
      <section className="console-panel zone-summary-panel">
        <div className="zone-summary-title"><div><h2>Hosted zone details</h2><p>{zone.zone_type === "public" ? "Public hosted zone" : "Private hosted zone"}</p></div><span className="zone-description">{zone.description || "No description"}</span></div>
        <dl className="zone-summary-grid"><div><dt>Hosted zone ID</dt><dd className="mono-text">{zone.id}</dd></div><div><dt>Record count</dt><dd>{records.length}</dd></div><div><dt>Type</dt><dd>{zone.zone_type === "public" ? "Public" : "Private"}</dd></div></dl>
      </section>
      <section className="console-panel records-panel">
        <div className="panel-heading"><div><h2>Records ({records.length})</h2><p>DNS records associated with {zone.name}</p></div><div className="record-toolbar-actions">
          <input ref={fileInputRef} className="visually-hidden" type="file" accept=".zone,.bind,.txt,text/plain" onChange={(event) => void importBindFile(event)} />
          <button className="secondary-button compact-button refresh-button" type="button" aria-label="Refresh records" title="Refresh" onClick={() => void refresh()}>↻</button>
          <button className="secondary-button compact-button" type="button" disabled={importing} onClick={() => fileInputRef.current?.click()}>{importing ? "Importing…" : "Import BIND"}</button>
          <button className="secondary-button compact-button" type="button" onClick={() => void exportZone("json")}>Export JSON</button>
          <button className="secondary-button compact-button" type="button" onClick={() => void exportZone("bind")}>Export BIND</button>
          <Link className="primary-button dashboard-action" href={`/hosted-zones/${encodeURIComponent(zoneId)}/records/new`}>Create record</Link>
        </div></div>
        {loading ? <p className="loading-message" role="status">Loading records…</p> : <DataTable ariaLabel="DNS records" rows={records} columns={columns} rowKey={(record) => record.id} isSelectable={(record) => !record.system_generated} searchText={(record) => `${record.name} ${record.type} ${record.routing_policy} ${record.set_identifier ?? ""} ${record.region ?? ""} ${record.failover_role ?? ""} ${JSON.stringify(record.values)}`} filters={filters} emptyTitle="No records found" emptyDescription="Create a DNS record or import a BIND zone file to define how traffic is routed for this domain." selection={{ selectedIds: selectedRecordIds, onChange: setSelectedRecordIds }} toolbarActions={selectedRecordIds.length ? <button className="secondary-button compact-button bulk-action-button" type="button" onClick={() => { setFormError(""); setDialog({ mode: "bulk-delete" }); }}>Delete selected ({selectedRecordIds.length})</button> : null} />}
      </section>
    </> : null}

    <Modal open={Boolean(dialog)} variant={dialog?.mode === "edit" ? "side-panel" : "dialog"} title={dialog?.mode === "edit" ? "Edit record" : dialog?.mode === "bulk-delete" ? "Delete selected records" : "Delete record"} description={formMode ? "Update this DNS record set." : undefined} onClose={() => { if (!busy) setDialog(null); }}
      footer={formMode ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button" type="submit" form="dns-record-form" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></> : dialog?.mode === "bulk-delete" ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeSelectedRecords()}>{busy ? "Deleting…" : `Delete ${selectedRecordIds.length} record${selectedRecordIds.length === 1 ? "" : "s"}`}</button></> : <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeRecord()}>{busy ? "Deleting…" : "Delete record"}</button></>}>
      {formMode ? <form id="dns-record-form" className="zone-form" onSubmit={saveRecord}>
        <label>Record name<input value={form.name} placeholder="www or @ for the zone apex" onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /><small>Use a relative name such as www, or @ for {zone?.name}. The record stays inside this hosted zone.</small></label>
        <div className="record-form-row"><label>Record type<select value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as DnsRecordType }))}>{DNS_RECORD_TYPES.map((type) => <option key={type} value={type} disabled={type === "SOA"}>{type === "SOA" ? "SOA (managed by hosted zone)" : type}</option>)}</select></label><label>TTL (seconds)<input type="number" min="1" max="2147483647" required value={form.ttl} onChange={(event) => setForm((current) => ({ ...current, ttl: event.target.value }))} /></label></div>
        <label>Routing policy<select value={form.routingPolicy} onChange={(event) => setForm((current) => ({ ...current, routingPolicy: event.target.value as RoutingPolicy }))}>{ROUTING_POLICIES.map((policy) => <option key={policy} value={policy}>{policy === "simple" ? "Simple routing" : `${policy[0].toUpperCase()}${policy.slice(1)} routing`}</option>)}</select><small>Simple routing is the default. Policy records sharing a name and type need unique set identifiers.</small></label>
        {form.routingPolicy !== "simple" ? <label>Set identifier<input required maxLength={128} value={form.setIdentifier} onChange={(event) => setForm((current) => ({ ...current, setIdentifier: event.target.value }))} placeholder="e.g. us-east-primary" /></label> : null}
        {form.routingPolicy === "weighted" ? <label>Weight<input type="number" min="0" max="255" required value={form.weight} onChange={(event) => setForm((current) => ({ ...current, weight: event.target.value }))} /><small>Allowed range: 0–255.</small></label> : null}
        {form.routingPolicy === "latency" ? <label>AWS region<input required maxLength={32} value={form.region} onChange={(event) => setForm((current) => ({ ...current, region: event.target.value }))} placeholder="us-east-1" /><small>Enter the AWS region serving this endpoint.</small></label> : null}
        {form.routingPolicy === "failover" ? <label>Failover role<select value={form.failoverRole} onChange={(event) => setForm((current) => ({ ...current, failoverRole: event.target.value as FailoverRole }))}><option value="primary">Primary</option><option value="secondary">Secondary</option></select></label> : null}
        <label>Value<textarea required rows={5} value={form.values} onChange={(event) => setForm((current) => ({ ...current, values: event.target.value }))} /><small>{valueHint[form.type]}</small></label>
        <p className="record-value-note">Routing policy metadata is stored with this record set. Multiple resource values for the set are entered on separate lines.</p>
        {formError ? <p className="form-error" role="alert">{formError}</p> : null}
      </form> : dialog?.mode === "bulk-delete" ? <div className="delete-confirmation"><p>Delete {selectedRecordIds.length} selected DNS record{selectedRecordIds.length === 1 ? "" : "s"}?</p><p>The records will be permanently removed from {zone?.name}.</p>{formError ? <p className="form-error" role="alert">{formError}</p> : null}</div> : dialog?.record ? <div className="delete-confirmation"><p>Delete the <strong>{dialog.record.type}</strong> record for <strong>{dialog.record.name}</strong>?</p><p>This record will be permanently removed from {zone?.name}.</p>{formError ? <p className="form-error" role="alert">{formError}</p> : null}</div> : null}
    </Modal>
  </>;
}
