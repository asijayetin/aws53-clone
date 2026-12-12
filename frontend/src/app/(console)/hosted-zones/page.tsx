"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable, type DataColumn, type DataFilter } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import {
  bulkDeleteHostedZones,
  deleteHostedZone,
  listHostedZones,
  updateHostedZone,
  type HostedZone,
} from "@/lib/api/hosted-zones";

type DialogMode = "edit" | "delete" | "bulk-delete" | "settings-info";
interface ZoneForm {
  name: string;
  zone_type: "public" | "private";
  description: string;
}

export default function HostedZonesPage() {
  const router = useRouter();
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
    try {
      const items = await listHostedZones();
      setZones(items);
      setSelectedZoneIds((current) => current.filter((id) => items.some((zone) => zone.id === id)));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not load hosted zones.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listHostedZones()
      .then((items) => {
        if (active) setZones(items);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "Could not load hosted zones.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedZones = useMemo(
    () => zones.filter((zone) => selectedZoneIds.includes(zone.id)),
    [selectedZoneIds, zones],
  );
  const singleSelectedZone = selectedZones.length === 1 ? selectedZones[0] : undefined;

  function openDialog(mode: DialogMode, zone?: HostedZone) {
    setForm(
      zone
        ? { name: zone.name, zone_type: zone.zone_type, description: zone.description ?? "" }
        : { name: "", zone_type: "public", description: "" },
    );
    setFormError("");
    setDialog({ mode, zone });
  }

  async function saveZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const input = { ...form, name: form.name.trim(), description: form.description.trim() || null };
      if (!dialog?.zone) return;
      await updateHostedZone(dialog.zone.id, input);
      setDialog(null);
      await refresh();
      notify({ title: "Hosted zone updated" });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to save the hosted zone.");
    } finally {
      setBusy(false);
    }
  }

  async function removeZone() {
    if (!dialog?.zone) return;
    setBusy(true);
    setFormError("");
    try {
      await deleteHostedZone(dialog.zone.id);
      setDialog(null);
      await refresh();
      notify({ title: "Hosted zone deleted", message: dialog.zone.name });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the hosted zone.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSelectedZones() {
    if (!selectedZoneIds.length) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await bulkDeleteHostedZones(selectedZoneIds);
      setSelectedZoneIds([]);
      setDialog(null);
      await refresh();
      notify({
        title: "Hosted zones deleted",
        message: `${result.deleted_count} hosted zone${result.deleted_count === 1 ? "" : "s"} removed.`,
      });
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Unable to delete the selected hosted zones.");
    } finally {
      setBusy(false);
    }
  }

  const columns = useMemo<DataColumn<HostedZone>[]>(
    () => [
      {
        key: "name",
        header: "Hosted zone name",
        sortValue: (zone) => zone.name,
        render: (zone) => (
          <Link className="table-link" href={`/hosted-zones/${encodeURIComponent(zone.id)}`}>
            {zone.name}
          </Link>
        ),
      },
      {
        key: "zone_type",
        header: "Type",
        sortValue: (zone) => zone.zone_type,
        render: (zone) => (zone.zone_type === "public" ? "Public" : "Private"),
      },
      {
        key: "created_by",
        header: "Created by",
        sortValue: () => "Route 53",
        render: () => "Route 53",
      },
      {
        key: "record_count",
        header: "Record count",
        sortValue: (zone) => zone.record_count,
        render: (zone) => zone.record_count.toLocaleString(),
      },
      {
        key: "description",
        header: "Description",
        sortValue: (zone) => zone.description ?? "",
        render: (zone) => zone.description || "—",
      },
      {
        key: "id",
        header: "Hosted zone ID",
        sortValue: (zone) => zone.id,
        render: (zone) => <span className="mono-text">{zone.id}</span>,
      },
    ],
    [],
  );

  const filters: DataFilter<HostedZone>[] = [
    {
      key: "zone_type",
      label: "Type",
      options: [
        { label: "Public", value: "public" },
        { label: "Private", value: "private" },
      ],
    },
  ];
  const editMode = dialog?.mode === "edit";

  return (
    <>
      <section className="console-panel">
        <div className="panel-heading">
          <div>
            <h2>Hosted zones ({loading ? "…" : zones.length})</h2>
            <p>
              Automatic mode is the current search behavior optimized for best filter results.{" "}
              <button
                type="button"
                className="aws-info-link"
                onClick={() => openDialog("settings-info")}
              >
                To change modes go to settings.
              </button>
            </p>
          </div>
          <div className="zone-page-actions">
            <button
              className="secondary-button refresh-button"
              type="button"
              aria-label="Refresh hosted zones"
              title="Refresh"
              onClick={() => void refresh()}
            >
              ↻
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={!singleSelectedZone}
              onClick={() => {
                if (singleSelectedZone) router.push(`/hosted-zones/${encodeURIComponent(singleSelectedZone.id)}`);
              }}
            >
              View details
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={!singleSelectedZone}
              onClick={() => {
                if (singleSelectedZone) openDialog("edit", singleSelectedZone);
              }}
            >
              Edit
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={selectedZones.length === 0}
              onClick={() => {
                if (selectedZones.length === 1) openDialog("delete", selectedZones[0]);
                else if (selectedZones.length > 1) openDialog("bulk-delete");
              }}
            >
              Delete{selectedZones.length > 1 ? ` (${selectedZones.length})` : ""}
            </button>
            <Link className="primary-button" href="/hosted-zones/new">
              Create hosted zone
            </Link>
          </div>
        </div>

        {error ? (
          <div className="inline-error" role="alert">
            <strong>Could not load hosted zones</strong>
            <p>{error}</p>
            <button className="secondary-button" type="button" onClick={() => void refresh()}>
              Retry
            </button>
          </div>
        ) : null}

        {loading ? (
          <p className="loading-message" role="status">
            Loading hosted zones…
          </p>
        ) : (
          <DataTable
            ariaLabel="Hosted zones"
            rows={zones}
            columns={columns}
            rowKey={(zone) => zone.id}
            searchText={(zone) => `${zone.name} ${zone.id} ${zone.zone_type} ${zone.description ?? ""}`}
            searchPlaceholder="Filter records by property or value"
            filters={filters}
            emptyTitle="No hosted zones"
            emptyDescription="Create a hosted zone to start managing DNS for a domain."
            selection={{ selectedIds: selectedZoneIds, onChange: setSelectedZoneIds }}
          />
        )}
      </section>

      <Modal
        open={Boolean(dialog)}
        title={
          dialog?.mode === "edit"
            ? "Edit hosted zone"
            : dialog?.mode === "bulk-delete"
              ? "Delete selected hosted zones"
              : dialog?.mode === "delete"
                ? "Delete hosted zone"
                : "Search behavior"
        }
        onClose={() => {
          if (!busy) setDialog(null);
        }}
        footer={
          editMode ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="primary-button" type="submit" form="zone-form" disabled={busy}>
                {busy ? "Saving…" : "Save changes"}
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
                onClick={() => void removeSelectedZones()}
              >
                {busy ? "Deleting…" : `Delete ${selectedZoneIds.length} hosted zones`}
              </button>
            </>
          ) : dialog?.mode === "delete" ? (
            <>
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="primary-button danger-button" type="button" disabled={busy} onClick={() => void removeZone()}>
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
        {editMode ? (
          <form id="zone-form" className="zone-form" onSubmit={saveZone}>
            <label>
              Domain name
              <input
                autoComplete="off"
                required
                maxLength={254}
                placeholder="example.com"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              />
              <small>Enter a fully qualified domain name, for example example.com.</small>
            </label>
            <label>
              Hosted zone type
              <select
                value={form.zone_type}
                onChange={(event) =>
                  setForm((current) => ({ ...current, zone_type: event.target.value as ZoneForm["zone_type"] }))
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
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              />
            </label>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </form>
        ) : dialog?.mode === "delete" && dialog.zone ? (
          <div className="delete-confirmation">
            <p>
              Delete hosted zone <strong>{dialog.zone.name}</strong>?
            </p>
            <p>
              Note: Customer-created DNS records must be deleted before deleting a hosted zone. System-generated NS and SOA records are removed automatically.
            </p>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
        ) : dialog?.mode === "bulk-delete" ? (
          <div className="delete-confirmation">
            <p>
              Delete {selectedZoneIds.length} selected hosted zones?
            </p>
            <p>Any zone containing customer-created DNS records cannot be deleted until its records are removed.</p>
            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            Automatic mode filters hosted zones client-side across domain name, zone ID, type, and description.
          </p>
        )}
      </Modal>
    </>
  );
}
