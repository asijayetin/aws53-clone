import { HostedZoneDetail } from "@/components/hosted-zones/HostedZoneDetail";

export default async function HostedZonePage({ params }: PageProps<"/hosted-zones/[zoneId]">) {
  const { zoneId } = await params;
  return <HostedZoneDetail zoneId={zoneId} />;
}
