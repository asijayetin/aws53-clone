import Link from "next/link";

const labels: Record<string, string> = {
  dashboard: "Dashboard",
  "hosted-zones": "Hosted zones",
  "traffic-policies": "Traffic policies",
  "health-checks": "Health checks",
  resolver: "Resolver",
  profiles: "Profiles",
};

export function Breadcrumbs({ pathname }: { pathname: string }) {
  const segments = pathname.split("/").filter(Boolean);
  const renderedSegments = segments;
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <Link href="/dashboard">Route 53</Link>
      {renderedSegments.map((segment, index) => {
        const href = `/${segments.slice(0, index + 1).join("/")}`;
        const label = labels[segment] ?? (segment === "new" && segments.includes("records") ? "Create record" : segment === "new" ? "Create hosted zone" : segments[0] === "hosted-zones" && index > 0 ? "Hosted zone details" : segment);
        const isLast = index === renderedSegments.length - 1;
        return (
          <span className="breadcrumb-segment" key={href}>
            <span className="breadcrumb-separator" aria-hidden="true">›</span>
            {isLast ? <span aria-current="page">{label}</span> : <Link href={href}>{label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}
