import { MockResourceWorkspace, type MockResource } from "@/components/console/MockResourceWorkspace";

const profiles: MockResource[] = [
  { id: "profile-1", name: "shared-services-profile", kind: "DNS profile", status: "Active", details: "Shared services VPC association" },
];

export default function ProfilesPage() {
  return <MockResourceWorkspace title="Profiles" description="Organize reusable DNS configurations and share them across your network environments." singular="Profile" actionLabel="Create profile" kindLabel="Profile type" initialRows={profiles} />;
}
