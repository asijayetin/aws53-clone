"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { DataTable, type DataColumn } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";

export interface MockResource { id: string; name: string; kind: string; status: string; details: string }

export function MockResourceWorkspace({
  title, description, singular, actionLabel, kindLabel, initialRows,
}: {
  title: string; description: string; singular: string; actionLabel: string; kindLabel: string; initialRows: MockResource[];
}) {
  const { notify } = useToast();
  const [rows, setRows] = useState(initialRows);
  const [storageReady, setStorageReady] = useState(false);
  const [dialog, setDialog] = useState<"create" | "delete" | null>(null);
  const [selected, setSelected] = useState<MockResource | null>(null);
  const [name, setName] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const storageKey = `route53-demo:${title.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      try {
        const stored = window.sessionStorage.getItem(storageKey);
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.every((row) => row && typeof row.id === "string" && typeof row.name === "string")) {
            if (active) setRows(parsed as MockResource[]);
          }
        }
      } catch { /* If session storage is disabled or invalid, use the sample rows. */ }
      if (active) setStorageReady(true);
    });
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => {
    if (storageReady) {
      try { window.sessionStorage.setItem(storageKey, JSON.stringify(rows)); }
      catch { /* The page remains usable even when browser storage is unavailable. */ }
    }
  }, [rows, storageKey, storageReady]);

  const columns = useMemo<DataColumn<MockResource>[]>(() => [
    { key: "name", header: "Name", render: (row) => <span className="table-link">{row.name}</span> },
    { key: "kind", header: kindLabel, render: (row) => row.kind },
    { key: "status", header: "Status", render: (row) => <span className={`resource-status${row.status.toLowerCase() === "healthy" || row.status.toLowerCase() === "active" ? " resource-status-good" : ""}`}>{row.status}</span> },
    { key: "details", header: "Details", render: (row) => row.details || "—" },
    { key: "actions", header: "Actions", render: (row) => <button className="text-button danger-text" type="button" onClick={() => { setSelected(row); setError(""); setDialog("delete"); }}>Delete</button> },
  ], [kindLabel]);

  function createResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError("Enter a name to continue."); return; }
    setRows((current) => [{ id: crypto.randomUUID(), name: name.trim(), kind: singular, status: "Active", details: details.trim() }, ...current]);
    setDialog(null); setName(""); setDetails(""); setError("");
    notify({ title: `${singular} added`, message: "This demo resource is stored for this page session." });
  }

  function deleteResource() {
    if (!selected) return;
    setRows((current) => current.filter((row) => row.id !== selected.id));
    notify({ title: `${singular} removed`, message: selected.name });
    setSelected(null); setDialog(null);
  }

  return <>
    <PageHeader title={title} description={description} />
    <section className="console-panel">
      <div className="panel-heading"><div><h2>{title} ({rows.length})</h2><p>Review and manage {title.toLocaleLowerCase()} in this Route 53 demo.</p></div><button className="primary-button" type="button" onClick={() => { setName(""); setDetails(""); setError(""); setDialog("create"); }}>{actionLabel}</button></div>
      <div className="mock-resource-banner"><strong>Demo workspace</strong><span>Sample resources are simulated locally and do not contact AWS.</span></div>
      <DataTable ariaLabel={title} rows={rows} columns={columns} searchText={(row) => `${row.name} ${row.kind} ${row.status} ${row.details}`} emptyTitle={`No ${title.toLocaleLowerCase()}`} emptyDescription={`Add a ${singular.toLocaleLowerCase()} to see it listed here.`} />
    </section>
    <Modal open={dialog === "create"} title={actionLabel} description={`Add a sample ${singular.toLocaleLowerCase()} to this local demo workspace.`} onClose={() => setDialog(null)} footer={<><button className="secondary-button" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="primary-button" type="submit" form="mock-resource-form">Create</button></>}>
      <form id="mock-resource-form" className="zone-form" onSubmit={createResource}>
        <label>Name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>{kindLabel} details <span className="field-optional">(optional)</span><input maxLength={240} value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Enter an endpoint, description, or region" /></label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </form>
    </Modal>
    <Modal open={dialog === "delete"} title={`Delete ${singular.toLocaleLowerCase()}`} onClose={() => setDialog(null)} footer={<><button className="secondary-button" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="primary-button danger-button" type="button" onClick={deleteResource}>Delete</button></>}>
      <p className="delete-confirmation">Remove <strong>{selected?.name}</strong> from this demo workspace?</p>
    </Modal>
  </>;
}
