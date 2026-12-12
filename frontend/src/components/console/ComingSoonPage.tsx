import { PageHeader } from "@/components/ui/PageHeader";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

const descriptions: Record<string, string> = {
  Dashboard: "View an overview of your Route 53 resources and activity.",
  "Traffic policies": "Create and manage traffic policies for routing DNS queries.",
  "Health checks": "Monitor the health of your endpoints and applications.",
  Resolver: "Manage DNS resolution between VPCs and your network.",
  Profiles: "Manage reusable DNS configurations for your network.",
};

export function ComingSoonPage({ title }: { title: string }) {
  return <>
    <PageHeader title={title} description={descriptions[title] ?? `Manage ${title.toLocaleLowerCase()} for your DNS environment.`} />
    <section className="console-panel coming-soon-panel">
      <div className="coming-soon-icon"><ConsoleIcon name="clock" size={25} /></div>
      <h2>Coming soon</h2>
      <p>This section is represented as a placeholder in this Route 53 clone.</p>
    </section>
  </>;
}
