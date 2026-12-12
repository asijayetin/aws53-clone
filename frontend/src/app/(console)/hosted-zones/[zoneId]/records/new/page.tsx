"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { createDnsRecords, DNS_RECORD_TYPES, type DnsRecordInput, type DnsRecordType, type FailoverRole, type RoutingPolicy } from "@/lib/api/dns-records";
import { getHostedZone, type HostedZone } from "@/lib/api/hosted-zones";

interface DraftRecord { key: string; name: string; type: DnsRecordType; ttl: string; values: string; routingPolicy: RoutingPolicy; setIdentifier: string; weight: string; region: string; failoverRole: FailoverRole }
const newDraft = (): DraftRecord => ({ key: crypto.randomUUID(), name: "", type: "A", ttl: "300", values: "", routingPolicy: "simple", setIdentifier: "", weight: "128", region: "", failoverRole: "primary" });
const valueHint: Record<DnsRecordType, string> = {
  A: "IPv4 address (one per line)", AAAA: "IPv6 address (one per line)", CNAME: "Canonical domain name (one per line)",
  TXT: "Text value (one per line)", MX: "Priority and mail server separated by a Tab (for example: 10<Tab>mail.example.com.)",
  NS: "Name server (one per line)", PTR: "Target domain name (one per line)",
  SRV: "Priority, weight, port, target separated by Tabs", CAA: "Flags, tag, value separated by Tabs",
  SOA: "Managed by the hosted zone; import a BIND file to update SOA parameters",
};

function parseValues(type: DnsRecordType, text: string): DnsRecordInput["values"] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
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
        if (fields.length !== 4 || !fields[3]) throw new Error("Each SRV value needs priority, weight, port, and target separated by Tabs.");
        return { priority: integer(fields[0], "Priority"), weight: integer(fields[1], "Weight"), port: integer(fields[2], "Port"), target: fields[3] };
      }
      if (type === "SOA") throw new Error("SOA records are managed by the hosted zone. Import a BIND file to update them.");
      if (fields.length !== 3 || !fields[1] || !fields[2]) throw new Error("Each CAA value needs flags, tag, and value separated by Tabs.");
      return { flags: integer(fields[0], "Flags"), tag: fields[1], value: fields[2] };
    }
    return { value: line };
  });
}

export default function CreateDnsRecordsPage() {
  const params = useParams<{ zoneId: string }>();
  const zoneId = params.zoneId;
  const router = useRouter();
  const { notify } = useToast();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [drafts, setDrafts] = useState<DraftRecord[]>([newDraft()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { getHostedZone(zoneId).then(setZone).catch(() => setZone(null)); }, [zoneId]);

  function updateDraft(key: string, changes: Partial<DraftRecord>) {
    setDrafts((current) => current.map((draft) => draft.key === key ? { ...draft, ...changes } : draft));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const records = drafts.map((draft) => {
        const ttl = Number(draft.ttl);
        if (!Number.isInteger(ttl) || ttl < 1 || ttl > 2_147_483_647) throw new Error("TTL must be a whole number greater than zero.");
        const record: DnsRecordInput = { name: draft.name.trim() || "@", type: draft.type, ttl, values: parseValues(draft.type, draft.values), routing_policy: draft.routingPolicy };
        if (draft.routingPolicy !== "simple") {
          if (!draft.setIdentifier.trim()) throw new Error("Set identifier is required for non-simple routing.");
          record.set_identifier = draft.setIdentifier.trim();
        }
        if (draft.routingPolicy === "weighted") {
          const weight = Number(draft.weight);
          if (!Number.isInteger(weight) || weight < 0 || weight > 255) throw new Error("Weight must be a whole number from 0 to 255.");
          record.weight = weight;
        } else if (draft.routingPolicy === "latency") {
          if (!/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/i.test(draft.region.trim())) throw new Error("Enter an AWS region such as us-east-1.");
          record.region = draft.region.trim();
        } else if (draft.routingPolicy === "failover") {
          record.failover_role = draft.failoverRole;
        }
        return record;
      });
      const created = await createDnsRecords(zoneId, records);
      notify({ title: "DNS records created", message: `${created.length} record set${created.length === 1 ? "" : "s"} added.` });
      router.push(`/hosted-zones/${encodeURIComponent(zoneId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create DNS records.");
    } finally { setBusy(false); }
  }

  return <>
    <div className="aws-page-breadcrumb"><Link href="/hosted-zones">Hosted zones</Link><span aria-hidden="true">›</span><Link href={`/hosted-zones/${encodeURIComponent(zoneId)}`}>{zone?.name ?? "Hosted zone"}</Link><span aria-hidden="true">›</span><span>Create record</span></div>
    <PageHeader title="Create record" description={zone ? `Add DNS records to ${zone.name}.` : "Add one or more DNS record sets to this hosted zone."} />
    <form className="record-create-form" onSubmit={submit}>
      {drafts.map((draft, index) => <section className="console-panel record-create-card" key={draft.key}>
        <header className="record-create-card-heading"><h2>Record {index + 1}</h2><button className="text-button danger-text" type="button" disabled={drafts.length === 1 || busy} onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}>Delete</button></header>
        <div className="record-create-grid">
          <label className="workflow-field">Record name<div className="record-name-control"><input autoComplete="off" placeholder="www" value={draft.name} onChange={(event) => updateDraft(draft.key, { name: event.target.value })} /><span>.{zone?.name ?? "example.com."}</span></div><small>Leave blank or enter @ to create a record at the zone root.</small></label>
          <label className="workflow-field">Record type<select value={draft.type} onChange={(event) => updateDraft(draft.key, { type: event.target.value as DnsRecordType, values: "" })}>{DNS_RECORD_TYPES.map((type) => <option value={type} key={type} disabled={type === "SOA"}>{type === "SOA" ? "SOA (managed by hosted zone)" : type}</option>)}</select></label>
          <label className="workflow-field record-value-field">Value<textarea required rows={4} value={draft.values} onChange={(event) => updateDraft(draft.key, { values: event.target.value })} /><small>{valueHint[draft.type]}. Multiple values can be entered on separate lines.</small></label>
          <label className="workflow-field record-ttl-field">TTL (seconds)<input type="number" min="1" max="2147483647" required value={draft.ttl} onChange={(event) => updateDraft(draft.key, { ttl: event.target.value })} /><small>Recommended values: 60 to 172800 seconds.</small></label>
        </div>
        <div className="record-policy-fields">
          <label className="workflow-field">Routing policy<select value={draft.routingPolicy} onChange={(event) => updateDraft(draft.key, { routingPolicy: event.target.value as RoutingPolicy })}><option value="simple">Simple routing</option><option value="weighted">Weighted routing</option><option value="latency">Latency routing</option><option value="failover">Failover routing</option></select><small>Simple routing preserves the existing record behavior.</small></label>
          {draft.routingPolicy !== "simple" ? <label className="workflow-field">Set identifier<input required maxLength={128} value={draft.setIdentifier} onChange={(event) => updateDraft(draft.key, { setIdentifier: event.target.value })} placeholder="e.g. us-east-primary" /><small>Must be unique among records with the same name and type.</small></label> : null}
          {draft.routingPolicy === "weighted" ? <label className="workflow-field">Weight<input type="number" min="0" max="255" required value={draft.weight} onChange={(event) => updateDraft(draft.key, { weight: event.target.value })} /><small>Allowed range: 0–255.</small></label> : null}
          {draft.routingPolicy === "latency" ? <label className="workflow-field">AWS region<input required maxLength={32} value={draft.region} onChange={(event) => updateDraft(draft.key, { region: event.target.value })} placeholder="us-east-1" /><small>Enter the AWS region serving this endpoint.</small></label> : null}
          {draft.routingPolicy === "failover" ? <label className="workflow-field">Failover role<select value={draft.failoverRole} onChange={(event) => updateDraft(draft.key, { failoverRole: event.target.value as FailoverRole })}><option value="primary">Primary</option><option value="secondary">Secondary</option></select><small>Add one primary and one secondary record set with another record.</small></label> : null}
        </div>
      </section>)}
      <button className="secondary-button add-record-button" type="button" disabled={busy || drafts.length >= 100} onClick={() => setDrafts((current) => [...current, newDraft()])}>Add another record</button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <footer className="workflow-form-footer"><Link className="secondary-button" href={`/hosted-zones/${encodeURIComponent(zoneId)}`}>Cancel</Link><button className="primary-button" type="submit" disabled={busy}>{busy ? "Creating…" : `Create ${drafts.length === 1 ? "record" : "records"}`}</button></footer>
    </form>
  </>;
}
