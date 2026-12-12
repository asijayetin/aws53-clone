import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { SampleResourceTable } from "@/components/console/SampleResourceTable";

interface ResourceSection {
  title: string;
  description: string;
  stats: Array<[string, string]>;
  columns: string[];
  rows: string[][];
  note: string;
}

const sections: Record<string, ResourceSection> = {
  cidr: {
    title: "CIDR collections",
    description: "Organize IP address ranges for IP-based routing policies.",
    stats: [["CIDR collections", "2"], ["Location blocks", "4"]],
    columns: ["Collection name", "Collection ID", "Locations", "Status"],
    rows: [["production-network", "a1b2c3d4", "2", "Active"], ["regional-services", "e5f6g7h8", "2", "Active"]],
    note: "CIDR examples are illustrative. Collection changes are not persisted in this assignment demo.",
  },
  policies: {
    title: "Traffic policies",
    description: "Create visual routing policies that describe how DNS traffic should reach your resources.",
    stats: [["Traffic policies", "2"], ["Policy versions", "3"]],
    columns: ["Policy name", "DNS type", "Versions", "Status"],
    rows: [["website-routing", "A", "2", "Active"], ["regional-failover", "CNAME", "1", "Draft"]],
    note: "Traffic policy entries are sample console data; hosted-zone and DNS record workflows are connected to SQLite.",
  },
  policyRecords: {
    title: "Policy records",
    description: "View DNS records that are associated with traffic policies.",
    stats: [["Policy records", "0"], ["Routing policies", "0"]],
    columns: ["Record name", "Type", "Policy", "Hosted zone"],
    rows: [],
    note: "No policy records are configured in this demo account. Standard DNS records are managed from Hosted zones.",
  },
  registeredDomains: {
    title: "Registered domains",
    description: "Review domain registrations associated with this Route 53 account.",
    stats: [["Registered domains", "1"], ["Auto-renew enabled", "1"]],
    columns: ["Domain name", "Expiry date", "Auto-renew", "Status"],
    rows: [["example.test", "Dec 12, 2027", "Yes", "Registered"]],
    note: "Domain registration is represented with sample data. This clone does not contact a domain registrar.",
  },
  requests: {
    title: "Pending domain requests",
    description: "Track domain registration and transfer requests.",
    stats: [["Pending requests", "0"], ["Recently completed", "1"]],
    columns: ["Request ID", "Domain name", "Request type", "Status"],
    rows: [],
    note: "There are no pending domain requests in the sample account.",
  },
  vpcs: {
    title: "VPCs",
    description: "View virtual private clouds associated with Route 53 Resolver resources.",
    stats: [["Associated VPCs", "2"], ["Resolver rules", "3"]],
    columns: ["VPC name", "VPC ID", "Region", "Status"],
    rows: [["application-vpc", "vpc-0a12bc34", "us-east-1", "Associated"], ["shared-services", "vpc-0567de89", "us-west-2", "Associated"]],
    note: "VPC information is sample data; this local clone is not connected to an AWS account.",
  },
  inbound: {
    title: "Inbound endpoints",
    description: "Endpoints let on-premises networks forward DNS queries to Resolver in a VPC.",
    stats: [["Inbound endpoints", "1"], ["IP addresses", "2"]],
    columns: ["Endpoint name", "VPC", "IP addresses", "Status"],
    rows: [["hybrid-dns-inbound", "application-vpc", "10.0.1.10 · 10.0.2.10", "Operational"]],
    note: "Endpoint details are illustrative and do not create network resources.",
  },
  outbound: {
    title: "Outbound endpoints",
    description: "Endpoints forward DNS queries from a VPC to resolvers on your network.",
    stats: [["Outbound endpoints", "1"], ["Forwarding rules", "2"]],
    columns: ["Endpoint name", "VPC", "IP addresses", "Status"],
    rows: [["corporate-dns-outbound", "shared-services", "10.2.1.20 · 10.2.2.20", "Operational"]],
    note: "Endpoint details are illustrative and do not create network resources.",
  },
  rules: {
    title: "Resolver rules",
    description: "Rules determine how Resolver routes DNS queries for selected domains.",
    stats: [["Resolver rules", "3"], ["VPC associations", "4"]],
    columns: ["Rule name", "Domain", "Rule type", "Status"],
    rows: [["forward-corp", "corp.example", "Forward", "Complete"], ["forward-internal", "internal.example", "Forward", "Complete"], ["system-default", "local", "System", "Complete"]],
    note: "Resolver rule rows are sample data and are not sent to AWS.",
  },
  queryLogging: {
    title: "Query logging",
    description: "Review query log configurations for DNS queries resolved by your VPCs.",
    stats: [["Log configurations", "1"], ["Associated VPCs", "2"]],
    columns: ["Configuration", "Destination", "VPC associations", "Status"],
    rows: [["central-dns-query-logs", "CloudWatch Logs (sample)", "2", "Active"]],
    note: "Logging configuration is a visual example only; no queries leave or enter this application.",
  },
  firewall: {
    title: "DNS Firewall rule groups",
    description: "Group domain rules that allow, block, or alert on DNS queries.",
    stats: [["Rule groups", "1"], ["Rules", "3"]],
    columns: ["Rule group", "Rules", "Associations", "Status"],
    rows: [["baseline-domain-protection", "3", "2 VPCs", "Complete"]],
    note: "DNS Firewall entries are sample data and do not filter real DNS traffic.",
  },
  profiles: {
    title: "Profiles",
    description: "View reusable DNS configurations that can be associated with VPCs.",
    stats: [["Profiles", "1"], ["VPC associations", "2"]],
    columns: ["Profile name", "Included resources", "Associations", "Status"],
    rows: [["shared-network-baseline", "1 rule group · 2 Resolver rules", "2 VPCs", "Complete"]],
    note: "Profiles are shown as sample data; profile changes are not persisted in this assignment demo.",
  },
};

export function ResourceSectionPage({ section }: { section: keyof typeof sections }) {
  const data = sections[section];
  return <>
    <PageHeader title={data.title} description={data.description} />
    <section className="dashboard-stat-grid resource-stat-grid" aria-label={`${data.title} totals`}>
      {data.stats.map(([label, value]) => <article className="console-panel dashboard-stat" key={label}><span>{label}</span><strong>{value}</strong><span className="dashboard-stat-note">Mock account</span></article>)}
    </section>
    <section className="console-panel resource-section-panel">
      <div className="panel-heading"><div><h2>{data.title} ({data.rows.length})</h2><p>Resources for the current mock account.</p></div></div>
      {data.rows.length ? <SampleResourceTable title={data.title} columns={data.columns} rows={data.rows} /> : <div className="table-empty-state"><strong>No {data.title.toLowerCase()} found</strong><p>{data.note}</p>{section === "policyRecords" ? <Link className="secondary-button resource-inline-link" href="/hosted-zones">Open hosted zones</Link> : null}</div>}
      <p className="resource-data-note">{data.note}</p>
    </section>
  </>;
}

const resolverLinks = [
  ["VPCs", "/resolver/vpcs", "Review VPCs associated with Resolver."],
  ["Inbound endpoints", "/resolver/inbound-endpoints", "Accept DNS queries from your network."],
  ["Outbound endpoints", "/resolver/outbound-endpoints", "Forward DNS queries to your network."],
  ["Rules", "/resolver/rules", "Control where domain queries are sent."],
  ["Query logging", "/resolver/query-logging", "Review query logging configurations."],
  ["DNS Firewall rule groups", "/dns-firewall/rule-groups", "Organize domain filtering rules."],
];

export function ResolverOverviewPage() {
  return <>
    <PageHeader title="Route 53 Resolver" description="Manage DNS resolution between your VPCs and your network. Choose a Resolver resource to view its configuration." />
    <section className="dashboard-stat-grid resource-stat-grid" aria-label="Resolver resource totals">
      <article className="console-panel dashboard-stat"><span>VPCs</span><strong>2</strong><Link href="/resolver/vpcs">View VPCs</Link></article>
      <article className="console-panel dashboard-stat"><span>Endpoints</span><strong>2</strong><Link href="/resolver/inbound-endpoints">View endpoints</Link></article>
      <article className="console-panel dashboard-stat"><span>Rules</span><strong>3</strong><Link href="/resolver/rules">View Resolver rules</Link></article>
      <article className="console-panel dashboard-stat"><span>Query logging</span><strong>1</strong><Link href="/resolver/query-logging">View configurations</Link></article>
    </section>
    <section className="resolver-resource-grid" aria-label="Resolver resources">{resolverLinks.map(([title, href, description]) => <Link className="console-panel resolver-resource-card" href={href} key={href}><span className="resolver-resource-icon">◇</span><span><strong>{title}</strong><small>{description}</small></span><span className="resolver-resource-arrow" aria-hidden="true">›</span></Link>)}</section>
    <p className="resource-data-note">Counts and resource details are sample data for this assignment clone. The app is not connected to an AWS account.</p>
  </>;
}

export function HealthChecksPage() {
  const rows = [
    ["website-primary", "Endpoint", "Healthy", "https://example.test/health", "30 seconds ago"],
    ["api-readiness", "Endpoint", "Healthy", "https://api.example.test/ready", "42 seconds ago"],
    ["database-tcp", "CloudWatch alarm", "Insufficient data", "us-east-1 · DatabaseCPU", "2 minutes ago"],
  ];
  return <>
    <PageHeader title="Health checks" description="Monitor endpoint availability and review how health checks can be associated with DNS routing." />
    <section className="dashboard-stat-grid resource-stat-grid" aria-label="Health check totals">
      <article className="console-panel dashboard-stat"><span>Health checks</span><strong>3</strong><span className="dashboard-stat-note">Sample account</span></article>
      <article className="console-panel dashboard-stat"><span>Healthy</span><strong className="health-stat-good">2</strong><span className="dashboard-stat-note">Last sample check</span></article>
      <article className="console-panel dashboard-stat"><span>Unhealthy</span><strong>0</strong><span className="dashboard-stat-note">No failed checks shown</span></article>
      <article className="console-panel dashboard-stat"><span>Insufficient data</span><strong>1</strong><span className="dashboard-stat-note">CloudWatch sample</span></article>
    </section>
    <section className="console-panel resource-section-panel">
      <div className="panel-heading"><div><h2>Health checks (3)</h2><p>Health status and endpoint monitoring examples.</p></div><button className="secondary-button" type="button" disabled title="Health check creation is outside this assignment's required backend scope">Create health check</button></div>
      <SampleResourceTable title="Health checks" columns={["Name", "Type", "Status", "Endpoint or alarm", "Last checked"]} rows={rows} />
      <p className="resource-data-note">These health checks are illustrative sample data only. Monitoring and create operations are not connected to AWS.</p>
    </section>
    <section className="console-panel health-info-panel"><h2>How health checks fit into Route 53</h2><p>Route 53 health checks monitor an endpoint or alarm. DNS failover can use health status to direct users to healthy resources. The assignment clone displays this console area as a mock section.</p></section>
  </>;
}
