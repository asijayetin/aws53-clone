"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api/client";
import { createHostedZone } from "@/lib/api/hosted-zones";

interface DraftTag {
  key: string;
  value: string;
}

export default function CreateHostedZonePage() {
  const router = useRouter();
  const { notify } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [zoneType, setZoneType] = useState<"public" | "private">("public");
  const [tags, setTags] = useState<DraftTag[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const zone = await createHostedZone({
        name: name.trim(),
        zone_type: zoneType,
        description: description.trim() || null,
      });
      notify({ title: "Hosted zone created", message: zone.name });
      router.push(`/hosted-zones/${encodeURIComponent(zone.id)}`);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not create the hosted zone.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Create hosted zone"
        infoAction={<span className="aws-info-link">Info</span>}
      />

      <form onSubmit={submit}>
        <section className="console-panel zone-create-panel">
          <header className="workflow-panel-header">
            <h2>Hosted zone configuration</h2>
            <p>
              A hosted zone is a container that holds information about how you want to route traffic for a domain, such as example.com, and its subdomains.
            </p>
          </header>

          <div className="zone-create-form">
            <label className="workflow-field">
              <span className="workflow-field-label-row">
                <span>Domain name</span>
                <span className="aws-info-link">Info</span>
              </span>
              <small>This is the name of the domain that you want to route traffic for.</small>
              <input
                autoFocus
                autoComplete="off"
                required
                maxLength={254}
                placeholder="example.com"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <small>
                Valid characters: a-z, 0-9, ! &quot; # $ % &amp; &apos; ( ) * + , - / : ; &lt; = &gt; ? @ [ \ ] ^ _ ` &#123; | &#125; . ~
              </small>
            </label>

            <label className="workflow-field">
              <span className="workflow-field-label-row">
                <span>
                  Description <span className="field-optional-italic">- optional</span>
                </span>
                <span className="aws-info-link">Info</span>
              </span>
              <small>This value lets you distinguish hosted zones that have the same name.</small>
              <textarea
                maxLength={256}
                rows={4}
                placeholder="The hosted zone is used for..."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <span className="character-count">
                The description can have up to 256 characters. {description.length}/256
              </span>
            </label>

            <fieldset className="zone-type-fieldset">
              <legend>
                Type <span className="aws-info-link" style={{ marginLeft: 4 }}>Info</span>
              </legend>
              <p>The type indicates whether you want to route traffic on the internet or in an Amazon VPC.</p>
              <div className="zone-type-options">
                <label className={`zone-type-card${zoneType === "public" ? " selected" : ""}`}>
                  <input
                    type="radio"
                    name="zone-type"
                    value="public"
                    checked={zoneType === "public"}
                    onChange={() => setZoneType("public")}
                  />
                  <span>
                    <strong>Public hosted zone</strong>
                    <small>A public hosted zone determines how traffic is routed on the internet.</small>
                  </span>
                </label>
                <label className={`zone-type-card${zoneType === "private" ? " selected" : ""}`}>
                  <input
                    type="radio"
                    name="zone-type"
                    value="private"
                    checked={zoneType === "private"}
                    onChange={() => setZoneType("private")}
                  />
                  <span>
                    <strong>Private hosted zone</strong>
                    <small>A private hosted zone determines how traffic is routed within an Amazon VPC.</small>
                  </span>
                </label>
              </div>
              {zoneType === "private" ? (
                <div className="aws-info-banner" style={{ marginTop: 12, maxWidth: 694 }}>
                  <span className="aws-info-banner-icon" aria-hidden="true">i</span>
                  <div>
                    <strong>VPC associations unavailable in backend:</strong> Private hosted zones are stored with <code className="mono-text">zone_type=&quot;private&quot;</code>, but associating Amazon VPCs is not supported by the current backend API.
                  </div>
                </div>
              ) : null}
            </fieldset>
          </div>
        </section>

        <section className="console-panel zone-create-panel">
          <header className="workflow-panel-header">
            <h2>
              <span>Tags</span>
              <span className="aws-info-link">Info</span>
            </h2>
            <p>Apply tags to hosted zones to help organize and identify them.</p>
          </header>
          <div className="zone-create-form">
            {tags.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                No tags associated with the resource.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                <div className="aws-info-banner" style={{ maxWidth: 680 }}>
                  <span className="aws-info-banner-icon" aria-hidden="true">i</span>
                  <div>
                    Tag persistence is not supported by the current backend API. Added tags are preview-only and will not be saved when creating the hosted zone.
                  </div>
                </div>
                {tags.map((tag, index) => (
                  <div key={index} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 10, maxWidth: 680 }}>
                    <input
                      className="workflow-field"
                      style={{ minHeight: 34, padding: "6px 10px", border: "1px solid var(--border-input)", borderRadius: 8 }}
                      placeholder="Key"
                      value={tag.key}
                      onChange={(event) =>
                        setTags((current) =>
                          current.map((item, idx) => (idx === index ? { ...item, key: event.target.value } : item)),
                        )
                      }
                    />
                    <input
                      style={{ minHeight: 34, padding: "6px 10px", border: "1px solid var(--border-input)", borderRadius: 8 }}
                      placeholder="Value - optional"
                      value={tag.value}
                      onChange={(event) =>
                        setTags((current) =>
                          current.map((item, idx) => (idx === index ? { ...item, value: event.target.value } : item)),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setTags((current) => current.filter((_, idx) => idx !== index))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div>
              <button
                type="button"
                className="secondary-button"
                disabled={tags.length >= 50}
                onClick={() => setTags((current) => [...current, { key: "", value: "" }])}
              >
                Add tag
              </button>
              <div style={{ marginTop: 6, fontSize: 12, color: "var(--text-muted)" }}>
                You can add up to {50 - tags.length} more tags.
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <p className="form-error" role="alert" style={{ marginBottom: 12 }}>
            {error}
          </p>
        ) : null}

        <footer className="workflow-form-actions">
          <Link className="form-cancel-link" href="/hosted-zones">
            Cancel
          </Link>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create hosted zone"}
          </button>
        </footer>
      </form>
    </>
  );
}
