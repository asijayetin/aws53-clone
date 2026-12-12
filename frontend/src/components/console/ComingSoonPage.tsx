import { PageHeader } from "@/components/ui/PageHeader";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

export function ComingSoonPage({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} description={`Manage ${title.toLocaleLowerCase()} for your DNS environment.`} />
      <section className="console-panel coming-soon-panel">
        <div className="coming-soon-icon"><ConsoleIcon name="clock" size={25} /></div>
        <h2>Coming soon</h2>
        <p>This Route 53 section is part of the console navigation and will be available in a future update.</p>
      </section>
    </>
  );
}
