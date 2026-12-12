"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { DataTable, type DataColumn, type DataFilter } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import { bulkDeleteDnsRecords, deleteDnsRecord, createDnsRecord, importBindRecords, listDnsRecords, updateDnsRecord, DNS_RECORD_TYPES, type DnsRecord, type DnsRecordInput, type DnsRecordType } from "@/lib/api/dns-records";
import { exportHostedZone, getHostedZone, type HostedZone } from "@/lib/api/hosted-zones";

type RecordDialogMode = "create" | "edit" | "delete" | "bulk-delete";
interface RecordForm { name: string; type: DnsRecordType; ttl: string; values: string }
const valueHint: Record<DnsRecordType, string> = {
  A: "IPv4 address, one per line (for example, 192.0.2.1)", AAAA: "IPv6 address, one per line",
  CNAME: "Canonical domain name, one per line (for example, app.example.net.)", TXT: "Text value, one per line",
  MX: "Priority and mail server separated by a Tab, one per line (for example, 10<Tab>mail.example.com.)",
  NS: "Name server, one per line", PTR: "Target domain name, one per line",
  SRV: "Priority, weight, port, target separated by Tabs, one value per line",
  CAA: "Flags, tag, value separated by Tabs (for example, 0<Tab>issue<Tab>letsencrypt.org)",
};

function serializeValues(record: DnsRecord) {
  return record.values.map((value) => {
    if (record.type === "MX") return `${value.priority}\t${value.exchange}`;
    if (record.type === "SRV") return `${value.priority}\t${value.weight}\t${value.port}\t${value.target}`;
    if (record.type === "CAA") return `${value.flags}\t${value.tag}\t${value.value}`;
    return String(value.value);
  }).join("\n");
}

function parseValues(type: DnsRecordType, text: string): DnsRecordInput["values"] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Add at least one record value.");
  return lines.map((line): Record<string, string | number> => {
    if (["MX", "SRV", "CAA"].includes(type)) {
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
  const [form, setForm] = useState<RecordForm>({ name: "", type: "A", ttl: "300", values: "" });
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
    } : { name: "", type: "A", ttl: "300", values: "" });
    setDialog({ mode, record });
  }, [zone]);

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setFormError("");
    try {
      const input = { name: form.name.trim() || "@", type: form.type, ttl: Number(form.ttl), values: parseValues(form.type, form.values) };
      if (!Number.isInteger(input.ttl) || input.ttl < 1 || input.ttl > 2147483647) throw new Error("TTL must be a whole number greater than zero.");
      if (dialog?.mode === "edit" && dialog.record) await updateDnsRecord(zoneId, dialog.record.id, input);
      else await createDnsRecord(zoneId, input);
      setDialog(null); await refresh();
      notify({ title: dialog?.mode === "edit" ? "Record updated" : "Record created" });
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
    { key: "type", header: "Type", render: (record) => record.type },
    { key: "values", header: "Value", render: (record) => <span className="record-values">{record.values.map((value) => Object.values(value).join(" ")).join(" · ")}</span> },
    { key: "ttl", header: "TTL (seconds)", render: (record) => record.ttl.toLocaleString() },
    { key: "actions", header: "Actions", render: (record) => <div className="row-actions"><button className="text-button" type="button" onClick={() => openDialog("edit", record)}>Edit</button><button className="text-button danger-text" type="button" onClick={() => openDialog("delete", record)}>Delete</button></div> },
  ], [openDialog]);
  const filters: DataFilter<DnsRecord>[] = [{ key: "type", label: "Record type", options: DNS_RECORD_TYPES.map((type) => ({ label: type, value: type })) }];
  const formMode = dialog?.mode === "create" || dialog?.mode === "edit";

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
          <button className="secondary-button compact-button" type="button" disabled={importing} onClick={() => fileInputRef.current?.click()}>{importing ? "Importing…" : "Import BIND"}</button>
          <button className="secondary-button compact-button" type="button" onClick={() => void exportZone("json")}>Export JSON</button>
          <button className="secondary-button compact-button" type="button" onClick={() => void exportZone("bind")}>Export BIND</button>
          <button className="primary-button" type="button" onClick={() => openDialog("create")}>Create record</button>
        </div></div>
        {loading ? <p className="loading-message" role="status">Loading records…</p> : <DataTable ariaLabel="DNS records" rows={records} columns={columns} rowKey={(record) => record.id} searchText={(record) => `${record.name} ${record.type} ${JSON.stringify(record.values)}`} filters={filters} emptyTitle="No records found" emptyDescription="Create a DNS record or import a BIND zone file to define how traffic is routed for this domain." selection={{ selectedIds: selectedRecordIds, onChange: setSelectedRecordIds }} toolbarActions={selectedRecordIds.length ? <button className="secondary-button compact-button bulk-action-button" type="button" onClick={() => { setFormError(""); setDialog({ mode: "bulk-delete" }); }}>Delete selected ({selectedRecordIds.length})</button> : null} />}
      </section>
    </> : null}

    <Modal open={Boolean(dialog)} title={dialog?.mode === "create" ? "Create record" : dialog?.mode === "edit" ? "Edit record" : dialog?.mode === "bulk-delete" ? "Delete selected records" : "Delete record"} description={formMode ? "Specify the record name, type, TTL, and one or more values." : undefined} onClose={() => { if (!busy) setDialog(null); }}
      footer={formMode ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button" type="submit" form="dns-record-form" disabled={busy}>{busy ? "Saving…" : dialog?.mode === "edit" ? "Save changes" : "Create record"}</button></> : dialog?.mode === "bulk-delete" ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeSelectedRecords()}>{busy ? "Deleting…" : `Delete ${selectedRecordIds.length} record${selectedRecordIds.length === 1 ? "" : "s"}`}</button></> : <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeRecord()}>{busy ? "Deleting…" : "Delete record"}</button></>}>
      {formMode ? <form id="dns-record-form" className="zone-form" onSubmit={saveRecord}>
        <label>Record name<input value={form.name} placeholder="www or @ for the zone apex" onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /><small>Use a relative name such as www, or @ for {zone?.name}. The record stays inside this hosted zone.</small></label>
        <div className="record-form-row"><label>Record type<select value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as DnsRecordType }))}>{DNS_RECORD_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}</select></label><label>TTL (seconds)<input type="number" min="1" max="2147483647" required value={form.ttl} onChange={(event) => setForm((current) => ({ ...current, ttl: event.target.value }))} /></label></div>
        <label>Value<textarea required rows={5} value={form.values} onChange={(event) => setForm((current) => ({ ...current, values: event.target.value }))} /><small>{valueHint[form.type]}</small></label>
        <p className="record-value-note">Simple routing is used for this clone. Multiple values in the same record set are entered on separate lines.</p>
        {formError ? <p className="form-error" role="alert">{formError}</p> : null}
      </form> : dialog?.mode === "bulk-delete" ? <div className="delete-confirmation"><p>Delete {selectedRecordIds.length} selected DNS record{selectedRecordIds.length === 1 ? "" : "s"}?</p><p>The records will be permanently removed from {zone?.name}.</p>{formError ? <p className="form-error" role="alert">{formError}</p> : null}</div> : dialog?.record ? <div className="delete-confirmation"><p>Delete the <strong>{dialog.record.type}</strong> record for <strong>{dialog.record.name}</strong>?</p><p>This record will be permanently removed from {zone?.name}.</p>{formError ? <p className="form-error" role="alert">{formError}</p> : null}</div> : null}
    </Modal>
  </>;
}
