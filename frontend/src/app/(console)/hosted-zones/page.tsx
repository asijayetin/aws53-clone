"use client";

import { DataTable, type DataColumn, type DataFilter } from "@/components/ui/DataTable";
import { PageHeader } from "@/components/ui/PageHeader";

interface HostedZoneRow {
  name: string;
  id: string;
  zoneType: string;
  recordCount: number;
  description: string;
}

const columns: DataColumn<HostedZoneRow>[] = [
  { key: "name", header: "Domain name", render: (zone) => <span className="table-link">{zone.name}</span> },
  { key: "id", header: "Hosted zone ID", render: (zone) => <span className="mono-text">{zone.id}</span> },
  { key: "zoneType", header: "Type", render: (zone) => zone.zoneType },
  { key: "recordCount", header: "Record count", render: (zone) => zone.recordCount.toLocaleString() },
  { key: "description", header: "Description", render: (zone) => zone.description || "—" },
];

const filters: DataFilter<HostedZoneRow>[] = [
  {
    key: "zoneType",
    label: "Zone type",
    options: [
      { label: "Public hosted zone", value: "public" },
      { label: "Private hosted zone", value: "private" },
    ],
  },
];

export default function HostedZonesPage() {
  return (
    <>
      <PageHeader
        title="Hosted zones"
        description="A hosted zone is a container for records that define how you want to route traffic for a domain."
      />
      <section className="console-panel">
        <div className="panel-heading">
          <div>
            <h2>Hosted zones</h2>
            <p>Manage the domains hosted in Route 53.</p>
          </div>
        </div>
        <DataTable
          ariaLabel="Hosted zones"
          rows={[]}
          columns={columns}
          searchText={(zone) => `${zone.name} ${zone.id} ${zone.description}`}
          filters={filters}
          emptyTitle="No hosted zones"
          emptyDescription="Hosted zones you create will appear here."
        />
      </section>
    </>
  );
}
