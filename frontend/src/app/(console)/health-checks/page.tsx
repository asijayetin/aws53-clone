import { MockResourceWorkspace, type MockResource } from "@/components/console/MockResourceWorkspace";

const checks: MockResource[] = [
  { id: "check-1", name: "example-web-endpoint", kind: "HTTPS", status: "Healthy", details: "https://example.com/health" },
  { id: "check-2", name: "api-endpoint", kind: "HTTP", status: "Healthy", details: "https://api.example.com/status" },
];

export default function HealthChecksPage() {
  return <MockResourceWorkspace title="Health checks" description="Monitor the health of your endpoints and control how DNS responds when an endpoint becomes unavailable." singular="Health check" actionLabel="Create health check" kindLabel="Protocol" initialRows={checks} />;
}
