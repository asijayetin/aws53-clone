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
    rows: [
      ["production-network", "a1b2c3d4", "2", "Active"],
      ["regional-services", "e5f6g7h8", "2", "Active"],
    ],
    note: "CIDR collection entries are illustrative UI previews. Backend persistence is not available for CIDR collections.",
  },
  policies: {
    title: "Traffic policies",
    description: "Create visual routing policies that describe how DNS traffic should reach your resources.",
    stats: [["Traffic policies", "2"], ["Policy versions", "3"]],
    columns: ["Policy name", "DNS type", "Versions", "Status"],
    rows: [
      ["website-routing", "A", "2", "Active"],
      ["regional-failover", "CNAME", "1", "Draft"],
    ],
    note: "Traffic policy entries are sample console data; hosted zones and DNS records are persisted via the backend API.",
  },
  policyRecords: {
    title: "Policy records",
    description: "View DNS records that are associated with traffic policies.",
    stats: [["Policy records", "0"], ["Routing policies", "0"]],
    columns: ["Record name", "Type", "Policy", "Hosted zone"],
    rows: [],
    note: "No policy records are configured in this preview account. Standard DNS records are managed from Hosted zones.",
  },
  registeredDomains: {
    title: "Registered domains",
    description: "Review domain registrations associated with this Route 53 account.",
    stats: [["Registered domains", "1"], ["Auto-renew enabled", "1"]],
    columns: ["Domain name", "Expiry date", "Auto-renew", "Status"],
    rows: [["example.test", "Dec 12, 2027", "Yes", "Registered"]],
    note: "Domain registration is represented with sample data. This local clone does not contact a domain registrar.",
  },
  requests: {
    title: "Requests",
    description: "Track domain registration and transfer requests.",
    stats: [["Pending requests", "0"], ["Recently completed", "1"]],
    columns: ["Request ID", "Domain name", "Request type", "Status"],
    rows: [],
    note: "There are no pending domain requests in this preview account.",
  },
  vpcs: {
    title: "VPCs",
    description: "View virtual private clouds associated with Route 53 Resolver resources.",
    stats: [["Associated VPCs", "2"], ["Resolver rules", "3"]],
    columns: ["VPC name", "VPC ID", "Region", "Status"],
    rows: [
      ["application-vpc", "vpc-0a12bc34", "us-east-1", "Associated"],
      ["shared-services", "vpc-0567de89", "us-west-2", "Associated"],
    ],
    note: "VPC information is sample preview data; Resolver endpoints require backend support not implemented in this project.",
  },
  inbound: {
    title: "Inbound endpoints",
    description: "Endpoints let on-premises networks forward DNS queries to Resolver in a VPC.",
    stats: [["Inbound endpoints", "1"], ["IP addresses", "2"]],
    columns: ["Endpoint name", "VPC", "IP addresses", "Status"],
    rows: [["hybrid-dns-inbound", "application-vpc", "10.0.1.10 · 10.0.2.10", "Operational"]],
    note: "Endpoint details are illustrative UI previews and do not create network resources.",
  },
  outbound: {
    title: "Outbound endpoints",
    description: "Endpoints forward DNS queries from a VPC to resolvers on your network.",
    stats: [["Outbound endpoints", "1"], ["Forwarding rules", "2"]],
    columns: ["Endpoint name", "VPC", "IP addresses", "Status"],
    rows: [["corporate-dns-outbound", "shared-services", "10.2.1.20 · 10.2.2.20", "Operational"]],
    note: "Endpoint details are illustrative UI previews and do not create network resources.",
  },
  rules: {
    title: "Rules",
    description: "Rules determine how Resolver routes DNS queries for selected domains.",
    stats: [["Resolver rules", "3"], ["VPC associations", "4"]],
    columns: ["Rule name", "Domain", "Rule type", "Status"],
    rows: [
      ["forward-corp", "corp.example", "Forward", "Complete"],
      ["forward-internal", "internal.example", "Forward", "Complete"],
      ["system-default", "local", "System", "Complete"],
    ],
    note: "Resolver rule rows are sample UI previews and are not persisted.",
  },
  queryLogging: {
    title: "Query logging",
    description: "Review query log configurations for DNS queries resolved by your VPCs.",
    stats: [["Log configurations", "1"], ["Associated VPCs", "2"]],
    columns: ["Configuration", "Destination", "VPC associations", "Status"],
    rows: [["central-dns-query-logs", "CloudWatch Logs (preview)", "2", "Active"]],
    note: "Logging configuration is a visual preview only; no queries leave or enter this application.",
  },
  outposts: {
    title: "Outposts",
    description: "Manage Route 53 Resolver instances running on AWS Outposts.",
    stats: [["Outpost resolvers", "0"], ["Endpoints", "0"]],
    columns: ["Resolver name", "Outpost ID", "Instance count", "Status"],
    rows: [],
    note: "No Outpost Resolver instances are configured. Outposts integration is a UI preview only.",
  },
  firewall: {
    title: "DNS Firewall rule groups",
    description: "Group domain rules that allow, block, or alert on DNS queries.",
    stats: [["Rule groups", "1"], ["Rules", "3"]],
    columns: ["Rule group", "Rules", "Associations", "Status"],
    rows: [["baseline-domain-protection", "3", "2 VPCs", "Complete"]],
    note: "DNS Firewall entries are sample UI previews and do not filter real DNS traffic.",
  },
  profiles: {
    title: "Profiles",
    description: "View reusable DNS configurations that can be associated with VPCs.",
    stats: [["Profiles", "1"], ["VPC associations", "2"]],
    columns: ["Profile name", "Included resources", "Associations", "Status"],
    rows: [["shared-network-baseline", "1 rule group · 2 Resolver rules", "2 VPCs", "Complete"]],
    note: "Profiles are shown as sample UI previews; profile changes are not persisted in this backend.",
  },
};

export function ResourceSectionPage({ section }: { section: keyof typeof sections }) {
  const data = sections[section];
  return (
    <>
      <PageHeader title={data.title} description={data.description} />
      <div className="aws-info-banner" style={{ marginBottom: 16 }}>
        <span className="aws-info-banner-icon" aria-hidden="true">i</span>
        <div>{data.note}</div>
      </div>
      <section className="dashboard-stat-grid resource-stat-grid" aria-label={`${data.title} totals`}>
        {data.stats.map(([label, value]) => (
          <article className="console-panel dashboard-stat" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <span className="dashboard-stat-note">Preview</span>
          </article>
        ))}
      </section>
      <section className="console-panel resource-section-panel">
        <div className="panel-heading">
          <div>
            <h2>{data.title} ({data.rows.length})</h2>
            <p>Sample resources in this section.</p>
          </div>
          <button type="button" className="secondary-button" disabled title="Not supported by current backend API">
            Create {data.title.toLowerCase().replace(/s$/, "")}
          </button>
        </div>
        {data.rows.length ? (
          <SampleResourceTable title={data.title} columns={data.columns} rows={data.rows} />
        ) : (
          <div className="table-empty-state">
            <strong>No {data.title.toLocaleLowerCase()} found</strong>
            <p>{data.note}</p>
            {section === "policyRecords" ? (
              <Link className="secondary-button" href="/hosted-zones">
                Open hosted zones
              </Link>
            ) : null}
          </div>
        )}
      </section>
    </>
  );
}

const resolverLinks = [
  ["VPCs", "/resolver/vpcs", "Review VPCs associated with Resolver."],
  ["Inbound endpoints", "/resolver/inbound-endpoints", "Accept DNS queries from your network."],
  ["Outbound endpoints", "/resolver/outbound-endpoints", "Forward DNS queries to your network."],
  ["Rules", "/resolver/rules", "Control where domain queries are sent."],
  ["Query logging", "/resolver/query-logging", "Review query logging configurations."],
  ["Outposts", "/resolver/outposts", "Manage Resolver instances on AWS Outposts."],
  ["DNS Firewall rule groups", "/dns-firewall/rule-groups", "Organize domain filtering rules."],
];

export function ResolverOverviewPage() {
  return (
    <>
      <PageHeader
        title="Route 53 Resolver"
        description="Manage DNS resolution between your VPCs and your network. Choose a Resolver resource to view its configuration."
      />
      <div className="aws-info-banner" style={{ marginBottom: 16 }}>
        <span className="aws-info-banner-icon" aria-hidden="true">i</span>
        <div>
          Counts and resource details in Resolver are illustrative UI previews. Hosted zones and DNS records use the live backend API.
        </div>
      </div>
      <section className="dashboard-stat-grid resource-stat-grid" aria-label="Resolver resource totals">
        <article className="console-panel dashboard-stat">
          <span>VPCs</span>
          <strong>2</strong>
          <Link href="/resolver/vpcs">View VPCs</Link>
        </article>
        <article className="console-panel dashboard-stat">
          <span>Endpoints</span>
          <strong>2</strong>
          <Link href="/resolver/inbound-endpoints">View endpoints</Link>
        </article>
        <article className="console-panel dashboard-stat">
          <span>Rules</span>
          <strong>3</strong>
          <Link href="/resolver/rules">View Resolver rules</Link>
        </article>
        <article className="console-panel dashboard-stat">
          <span>Query logging</span>
          <strong>1</strong>
          <Link href="/resolver/query-logging">View configurations</Link>
        </article>
      </section>
      <section className="resolver-resource-grid" aria-label="Resolver resources">
        {resolverLinks.map(([title, href, description]) => (
          <Link className="console-panel resolver-resource-card" href={href} key={href}>
            <span className="resolver-resource-icon">◇</span>
            <span>
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
            <span className="resolver-resource-arrow" aria-hidden="true">›</span>
          </Link>
        ))}
      </section>
    </>
  );
}
