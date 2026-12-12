import { MockResourceWorkspace, type MockResource } from "@/components/console/MockResourceWorkspace";

const endpoints: MockResource[] = [
  { id: "resolver-1", name: "production-inbound", kind: "Inbound endpoint", status: "Active", details: "us-east-1 · 2 IP addresses" },
  { id: "resolver-2", name: "shared-outbound", kind: "Outbound endpoint", status: "Active", details: "us-west-2 · 2 IP addresses" },
];

export default function ResolverPage() {
  return <MockResourceWorkspace title="Resolver" description="Manage DNS resolution between your VPCs and on-premises networks." singular="Resolver endpoint" actionLabel="Create endpoint" kindLabel="Endpoint configuration" initialRows={endpoints} />;
}
