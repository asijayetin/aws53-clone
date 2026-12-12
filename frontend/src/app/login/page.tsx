"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { getSession, login } from "@/lib/api/auth";

export default function LoginPage() {
  const router = useRouter();
  const [accountId, setAccountId] = useState("111122223333");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSession().then((session) => { if (session.authenticated) router.replace("/dashboard"); }).catch(() => undefined);
  }, [router]);

  async function signInWith(credentials: { username: string; password: string }) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await login(credentials);
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 401
        ? "Username or password is incorrect."
        : cause instanceof ApiError && cause.status === 429
          ? "Too many failed sign-in attempts. Wait a while, then try again."
          : "Could not reach the backend. Check that FastAPI is running and try again.");
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void signInWith({ username, password });
  }

  return (
    <main className="signin-page">
      <div className="signin-topline"><span>English <span aria-hidden="true">▾</span></span></div>
      <div className="signin-aws-wordmark" aria-label="AWS">aws<span className="signin-aws-smile" /></div>
      <section className="login-card signin-card">
        <h1>IAM user sign in</h1>
        <form className="signin-form" onSubmit={submit}>
          <label>Account ID (12 digits) or account alias<input autoComplete="off" maxLength={128} value={accountId} onChange={(event) => setAccountId(event.target.value)} /></label>
          <label>IAM username<input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} /></label>
          <label>Password<input autoComplete="current-password" type={showPassword ? "text" : "password"} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <div className="signin-options"><label className="show-password"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} /> Show password</label><button className="signin-help" type="button" onClick={() => setError("Contact your administrator for sign-in help.")}>Having trouble?</button></div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="primary-button signin-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <div className="signin-divider"><span>OR</span></div>
        <button className="signin-root-button" type="button" onClick={() => void signInWith({ username: "demo", password: "demo" })} disabled={busy}>
          {busy ? "Signing in…" : "Sign in with demo account"}
        </button>
        <p className="signin-demo-note">
          Demo account for application review: username <strong>demo</strong>, password <strong>demo</strong>.
          Click the button above to sign in automatically and explore the application.
        </p>
      </section>
      <footer className="signin-footer">AWS Route 53 Clone · Mock sign-in for assignment use</footer>
    </main>
  );
}
