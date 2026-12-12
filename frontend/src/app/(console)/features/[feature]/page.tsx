import { notFound } from "next/navigation";
import { MockResourceWorkspace } from "@/components/console/MockResourceWorkspace";
import { featureDefinitions } from "@/components/console/feature-data";

export default async function FeaturePage({ params }: PageProps<"/features/[feature]">) {
  const { feature } = await params;
  const definition = featureDefinitions[feature];
  if (!definition) notFound();
  return <MockResourceWorkspace key={feature} title={definition.title} description={definition.description} singular={definition.singular} actionLabel={definition.action} kindLabel={definition.column} initialRows={definition.rows} />;
}
