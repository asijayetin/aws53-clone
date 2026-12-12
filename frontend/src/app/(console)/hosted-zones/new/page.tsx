"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import { createHostedZone } from "@/lib/api/hosted-zones";

export default function CreateHostedZonePage() {
  const router = useRouter();
  const { notify } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [zoneType, setZoneType] = useState<"public" | "private">("public");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const zone = await createHostedZone({ name: name.trim(), zone_type: zoneType, description: description.trim() || null });
      notify({ title: "Hosted zone created", message: zone.name });
      router.push(`/hosted-zones/${encodeURIComponent(zone.id)}`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not create the hosted zone.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="aws-page-breadcrumb"><Link href="/hosted-zones">Hosted zones</Link><span aria-hidden="true">›</span><span>Create hosted zone</span></div>
    <PageHeader title="Create hosted zone" />
    <section className="console-panel zone-create-panel">
      <header className="workflow-panel-header"><h2>Hosted zone configuration</h2><p>A hosted zone is a container for records that define how you want to route traffic for a domain and its subdomains.</p></header>
      <form className="zone-create-form" onSubmit={submit}>
        <label className="workflow-field">Domain name <span className="field-info">Info</span><small>This is the domain name that you want to route traffic for.</small><input autoFocus autoComplete="off" required maxLength={254} placeholder="example.com" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="workflow-field">Description <span className="field-optional">– optional</span><span className="field-info">Info</span><small>Use a description to distinguish hosted zones.</small><textarea maxLength={256} rows={4} placeholder="The hosted zone is used for…" value={description} onChange={(event) => setDescription(event.target.value)} /><span className="character-count">{description.length}/256</span></label>
        <fieldset className="zone-type-fieldset"><legend>Type <span className="field-info">Info</span></legend><p>The type indicates whether you want to route traffic on the internet or within a private network.</p><div className="zone-type-options">
          <label className={`zone-type-card${zoneType === "public" ? " selected" : ""}`}><input type="radio" name="zone-type" value="public" checked={zoneType === "public"} onChange={() => setZoneType("public")} /><span><strong>Public hosted zone</strong><small>A public hosted zone routes traffic on the internet.</small></span></label>
          <label className={`zone-type-card${zoneType === "private" ? " selected" : ""}`}><input type="radio" name="zone-type" value="private" checked={zoneType === "private"} onChange={() => setZoneType("private")} /><span><strong>Private hosted zone</strong><small>A private hosted zone routes traffic within a private network.</small></span></label>
        </div></fieldset>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <footer className="workflow-form-footer"><Link className="secondary-button" href="/hosted-zones">Cancel</Link><button className="primary-button" type="submit" disabled={busy}>{busy ? "Creating…" : "Create hosted zone"}</button></footer>
      </form>
    </section>
  </>;
}
