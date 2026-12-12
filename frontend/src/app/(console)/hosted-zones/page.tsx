"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { DataTable, type DataColumn, type DataFilter } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import { bulkDeleteHostedZones, createHostedZone, deleteHostedZone, listHostedZones, updateHostedZone, type HostedZone } from "@/lib/api/hosted-zones";

type DialogMode = "create" | "edit" | "view" | "delete" | "bulk-delete";
interface ZoneForm { name: string; zone_type: "public" | "private"; description: string }

export default function HostedZonesPage() {
  const { notify } = useToast();
  const [zones, setZones] = useState<HostedZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ mode: DialogMode; zone?: HostedZone } | null>(null);
  const [form, setForm] = useState<ZoneForm>({ name: "", zone_type: "public", description: "" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setZones(await listHostedZones()); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not load hosted zones."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    listHostedZones().then((items) => { if (active) setZones(items); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof ApiError ? cause.message : "Could not load hosted zones."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function openDialog(mode: DialogMode, zone?: HostedZone) {
    setForm(zone ? { name: zone.name, zone_type: zone.zone_type, description: zone.description ?? "" } : { name: "", zone_type: "public", description: "" });
    setFormError("");
    setDialog({ mode, zone });
  }

  async function saveZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setFormError("");
    try {
      const input = { ...form, name: form.name.trim(), description: form.description.trim() || null };
      if (dialog?.mode === "edit" && dialog.zone) await updateHostedZone(dialog.zone.id, input);
      else await createHostedZone(input);
      setDialog(null);
      await refresh();
      notify({ title: dialog?.mode === "edit" ? "Hosted zone updated" : "Hosted zone created" });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to save the hosted zone.");
    } finally { setBusy(false); }
  }

  async function removeZone() {
    if (!dialog?.zone) return;
    setBusy(true); setFormError("");
    try {
      await deleteHostedZone(dialog.zone.id);
      setDialog(null);
      await refresh();
      notify({ title: "Hosted zone deleted", message: dialog.zone.name });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the hosted zone.");
    } finally { setBusy(false); }
  }

  async function removeSelectedZones() {
    if (!selectedZoneIds.length) return;
    setBusy(true); setFormError("");
    try {
      const result = await bulkDeleteHostedZones(selectedZoneIds);
      setSelectedZoneIds([]); setDialog(null);
      await refresh();
      notify({ title: "Hosted zones deleted", message: `${result.deleted_count} hosted zone${result.deleted_count === 1 ? "" : "s"} removed.` });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the selected hosted zones.");
    } finally { setBusy(false); }
  }

  const columns = useMemo<DataColumn<HostedZone>[]>(() => [
    { key: "name", header: "Domain name", render: (zone) => <Link className="table-link" href={`/hosted-zones/${encodeURIComponent(zone.id)}`}>{zone.name}</Link> },
    { key: "id", header: "Hosted zone ID", render: (zone) => <span className="mono-text">{zone.id}</span> },
    { key: "zone_type", header: "Type", render: (zone) => zone.zone_type === "public" ? "Public hosted zone" : "Private hosted zone" },
    { key: "record_count", header: "Record count", render: (zone) => zone.record_count.toLocaleString() },
    { key: "description", header: "Description", render: (zone) => zone.description || "—" },
    { key: "actions", header: "Actions", render: (zone) => <div className="row-actions"><button className="text-button" type="button" onClick={() => openDialog("edit", zone)}>Edit</button><button className="text-button danger-text" type="button" onClick={() => openDialog("delete", zone)}>Delete</button></div> },
  ], []);
  const filters: DataFilter<HostedZone>[] = [{ key: "zone_type", label: "Zone type", options: [{ label: "Public hosted zone", value: "public" }, { label: "Private hosted zone", value: "private" }] }];
  const editMode = dialog?.mode === "create" || dialog?.mode === "edit";

  return <>
    <PageHeader title="Hosted zones" description="A hosted zone is a container for records that define how you want to route traffic for a domain." />
    <section className="console-panel">
      <div className="panel-heading">
        <div><h2>Hosted zones</h2><p>Manage the domains hosted in Route 53.</p></div>
        <button className="primary-button" type="button" onClick={() => openDialog("create")}>Create hosted zone</button>
      </div>
      {error ? <div className="inline-error" role="alert"><strong>Could not load hosted zones</strong><p>{error}</p><button className="secondary-button" type="button" onClick={() => void refresh()}>Retry</button></div> : null}
      {loading ? <p className="loading-message" role="status">Loading hosted zones…</p> : <DataTable ariaLabel="Hosted zones" rows={zones} columns={columns} rowKey={(zone) => zone.id} searchText={(zone) => `${zone.name} ${zone.id} ${zone.description ?? ""}`} filters={filters} emptyTitle="No hosted zones" emptyDescription="Create a hosted zone to start managing DNS for a domain." selection={{ selectedIds: selectedZoneIds, onChange: setSelectedZoneIds }} toolbarActions={selectedZoneIds.length ? <button className="secondary-button compact-button bulk-action-button" type="button" onClick={() => { setFormError(""); setDialog({ mode: "bulk-delete" }); }}>Delete selected ({selectedZoneIds.length})</button> : null} />}
    </section>

    <Modal open={Boolean(dialog)} title={dialog?.mode === "create" ? "Create hosted zone" : dialog?.mode === "edit" ? "Edit hosted zone" : dialog?.mode === "bulk-delete" ? "Delete selected hosted zones" : dialog?.mode === "delete" ? "Delete hosted zone" : "Hosted zone details"} description={dialog?.mode === "create" ? "Enter the domain and settings for this hosted zone." : undefined} onClose={() => { if (!busy) setDialog(null); }}
      footer={editMode ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button" type="submit" form="zone-form" disabled={busy}>{busy ? "Saving…" : dialog?.mode === "edit" ? "Save changes" : "Create hosted zone"}</button></> : dialog?.mode === "bulk-delete" ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeSelectedZones()}>{busy ? "Deleting…" : `Delete ${selectedZoneIds.length} hosted zone${selectedZoneIds.length === 1 ? "" : "s"}`}</button></> : dialog?.mode === "delete" ? <><button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeZone()}>{busy ? "Deleting…" : "Delete hosted zone"}</button></> : <button className="secondary-button" type="button" onClick={() => setDialog(null)}>Close</button>}>
      {editMode ? <form id="zone-form" className="zone-form" onSubmit={saveZone}>
        <label>Domain name<input autoComplete="off" required maxLength={254} placeholder="example.com" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /><small>Enter a fully qualified domain name, for example example.com.</small></label>
        <label>Hosted zone type<select value={form.zone_type} onChange={(event) => setForm((current) => ({ ...current, zone_type: event.target.value as ZoneForm["zone_type"] }))}><option value="public">Public hosted zone</option><option value="private">Private hosted zone</option></select></label>
        <label>Description <span className="field-optional">(optional)</span><textarea maxLength={500} rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
        {formError ? <p className="form-error" role="alert">{formError}</p> : null}
      </form> : dialog?.mode === "view" && dialog.zone ? <dl className="zone-details"><dt>Domain name</dt><dd>{dialog.zone.name}</dd><dt>Hosted zone ID</dt><dd className="mono-text">{dialog.zone.id}</dd><dt>Type</dt><dd>{dialog.zone.zone_type === "public" ? "Public hosted zone" : "Private hosted zone"}</dd><dt>Record count</dt><dd>{dialog.zone.record_count.toLocaleString()}</dd><dt>Description</dt><dd>{dialog.zone.description || "No description"}</dd><dt>Created</dt><dd>{new Date(dialog.zone.created_at).toLocaleString()}</dd></dl> : dialog?.mode === "delete" && dialog.zone ? <div className="delete-confirmation"><p>Delete <strong>{dialog.zone.name}</strong>?</p><p>This permanently removes the hosted zone and all {dialog.zone.record_count} DNS records in it.</p>{formError ? <p className="form-error" role="alert">{formError}</p> : null}</div> : dialog?.mode === "bulk-delete" ? <div className="delete-confirmation"><p>Delete {selectedZoneIds.length} selected hosted zone{selectedZoneIds.length === 1 ? "" : "s"}?</p><p>Every DNS record in those zones will be permanently removed as well.</p>{formError ? <p className="form-error" role="alert">{formError}</p> : null}</div> : null}
    </Modal>
  </>;
}
