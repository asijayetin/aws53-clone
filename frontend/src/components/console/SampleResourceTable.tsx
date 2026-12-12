"use client";

import { useMemo, useState } from "react";

export function SampleResourceTable({ title, columns, rows }: { title: string; columns: string[]; rows: string[][] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized ? rows.filter((row) => row.some((value) => value.toLocaleLowerCase().includes(normalized))) : rows;
  }, [query, rows]);
  return <>
    <div className="table-toolbar">
      <label className="search-control"><span aria-hidden="true">⌕</span><input aria-label={`Filter ${title}`} placeholder="Filter by property or value" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <span className="table-result-count">{filtered.length} result{filtered.length === 1 ? "" : "s"}</span>
    </div>
    {filtered.length ? <div className="table-scroll"><table className="resource-table"><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{filtered.map((row) => <tr key={row[0]}>{row.map((value, index) => <td key={`${row[0]}-${index}`}>{index === 0 ? <span className="table-link">{value}</span> : columns[index] === "Status" ? <span className={`sample-status${["Healthy", "Operational", "Active", "Associated", "Complete", "Registered"].includes(value) ? " sample-status-good" : ""}`}><span />{value}</span> : value}</td>)}</tr>)}</tbody></table></div> : <div className="table-empty-state"><strong>{rows.length ? "No matching resources" : `No ${title.toLocaleLowerCase()} found`}</strong><p>{rows.length ? "Try a different search term." : "There are no entries in this sample account."}</p></div>}
  </>;
}
