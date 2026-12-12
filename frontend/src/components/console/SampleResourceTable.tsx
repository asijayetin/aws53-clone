"use client";

import { useMemo, useState } from "react";
import { ConsoleIcon } from "@/components/ui/ConsoleIcon";

export function SampleResourceTable({
  title,
  columns,
  rows,
  onRowClick,
}: {
  title: string;
  columns: string[];
  rows: string[][];
  onRowClick?: (row: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized ? rows.filter((row) => row.some((value) => value.toLocaleLowerCase().includes(normalized))) : rows;
  }, [query, rows]);

  return (
    <>
      <div className="table-toolbar">
        <div className="table-toolbar-left">
          <label className="search-control">
            <span className="visually-hidden">Filter {title}</span>
            <ConsoleIcon name="search" size={15} />
            <input
              aria-label={`Filter ${title}`}
              placeholder="Filter records by property or value"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div className="table-toolbar-right">
          <span className="table-result-count">
            {filtered.length} result{filtered.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {filtered.length ? (
        <div className="table-scroll">
          <table className="resource-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr
                  key={row[0]}
                  style={onRowClick ? { cursor: "pointer" } : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {row.map((value, index) => (
                    <td key={`${row[0]}-${index}`}>
                      {index === 0 ? (
                        <span className="table-link">{value}</span>
                      ) : columns[index] === "Status" ? (
                        <span
                          className={`sample-status${["Healthy", "Operational", "Active", "Associated", "Complete", "Registered"].includes(value) ? " sample-status-good" : ""}`}
                        >
                          <span />
                          {value}
                        </span>
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-empty-state">
          <strong>{rows.length ? "No matching resources" : `No ${title.toLocaleLowerCase()} found`}</strong>
          <p>{rows.length ? "Try a different search term." : "There are no entries in this preview account."}</p>
        </div>
      )}
    </>
  );
}
