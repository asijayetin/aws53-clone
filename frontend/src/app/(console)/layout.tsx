import { ConsoleShell } from "@/components/console/ConsoleShell";
import { Suspense } from "react";

export default function ConsoleLayout({ children }: LayoutProps<"/">) {
  return <Suspense fallback={<main className="auth-gate" role="status">Loading Route 53 console…</main>}><ConsoleShell>{children}</ConsoleShell></Suspense>;
}
