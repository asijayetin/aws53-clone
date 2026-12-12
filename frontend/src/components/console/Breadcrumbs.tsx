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
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <Link href="/hosted-zones">Route 53</Link>
      {segments.map((segment, index) => {
        const href = `/${segments.slice(0, index + 1).join("/")}`;
        const label = labels[segment] ?? segment;
        const isLast = index === segments.length - 1;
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
