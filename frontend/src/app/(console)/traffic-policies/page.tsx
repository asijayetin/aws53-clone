import { MockResourceWorkspace, type MockResource } from "@/components/console/MockResourceWorkspace";

const policies: MockResource[] = [
  { id: "policy-1", name: "global-app-routing", kind: "Latency", status: "Active", details: "Routes to the lowest-latency endpoint" },
  { id: "policy-2", name: "regional-failover", kind: "Failover", status: "Active", details: "Primary and secondary endpoints" },
];

export default function TrafficPoliciesPage() {
  return <MockResourceWorkspace title="Traffic policies" description="Define reusable routing rules for directing DNS queries to the right application endpoints." singular="Traffic policy" actionLabel="Create traffic policy" kindLabel="Routing policy" initialRows={policies} />;
}
