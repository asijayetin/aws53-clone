"use client";

import { useEffect, useState } from "react";
import { fetchHealthStatus, type HealthStatus } from "@/lib/api/health";
import styles from "./page.module.css";

type ConnectionState = "checking" | "connected" | "unavailable";

export default function Home() {
  const [state, setState] = useState<ConnectionState>("checking");
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    let active = true;
    fetchHealthStatus()
      .then((result) => {
        if (!active) return;
        setHealth(result);
        setState("connected");
      })
      .catch(() => {
        if (active) setState("unavailable");
      });
    return () => { active = false; };
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brandMark} aria-hidden="true">53</span>
        <span className={styles.brand}>Route 53</span>
        <span className={styles.environment}>LOCAL DEVELOPMENT</span>
      </header>
      <main className={styles.content}>
        <p className={styles.eyebrow}>AMAZON ROUTE 53</p>
        <h1>DNS management console</h1>
        <p className={styles.description}>
          This page checks that the Next.js frontend can reach the FastAPI service and its SQLite database.
        </p>
        <div className={styles.statusPanel} aria-live="polite">
          <span className={`${styles.indicator} ${styles[state]}`} />
          <div>
            <strong>
              {state === "checking" && "Checking service connection…"}
              {state === "connected" && "Backend and database connected"}
              {state === "unavailable" && "Backend connection unavailable"}
            </strong>
            <p>
              {health
                ? `API status: ${health.status} · Database: ${health.database}`
                : state === "unavailable"
                  ? "Start the FastAPI server on port 8000 to connect."
                  : "Contacting the local API…"}
            </p>
          </div>
        </div>
      </main>
      <footer className={styles.footer}>AWS Route 53 Clone · Local development</footer>
    </div>
  );
}
