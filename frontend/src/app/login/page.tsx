"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { getSession, login } from "@/lib/api/auth";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("demo");
  const [password, setPassword] = useState("demo");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSession().then((session) => { if (session.authenticated) router.replace("/hosted-zones"); }).catch(() => undefined);
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login({ username, password });
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/hosted-zones");
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 401 ? "Username or password is incorrect." : "Could not reach the backend. Check that FastAPI is running and try again.");
    } finally { setBusy(false); }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand"><span className="console-brand-mark">53</span><strong>Route 53</strong></div>
        <p className="eyebrow">LOCAL DEVELOPMENT</p>
        <h1>Sign in to Route 53</h1>
        <p className="login-description">Use the mock credentials configured for your local API.</p>
        <form className="zone-form" onSubmit={submit}>
          <label>Username<input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} /></label>
          <label>Password<input autoComplete="current-password" type="password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="mock-credentials">Default local credentials: <code>demo / demo</code></p>
      </section>
    </main>
  );
}
