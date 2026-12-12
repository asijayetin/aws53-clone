"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ConsoleIcon } from "./ConsoleIcon";

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
}

export interface DataFilter<T> {
  key: keyof T;
  label: string;
  options: Array<{ label: string; value: string }>;
}

interface DataTableProps<T> {
  ariaLabel: string;
  rows: T[];
  columns: DataColumn<T>[];
  rowKey?: (row: T) => string;
  searchText: (row: T) => string;
  filters?: DataFilter<T>[];
  pageSize?: number;
  emptyTitle: string;
  emptyDescription: string;
}

export function DataTable<T>({
  ariaLabel,
  rows,
  columns,
  rowKey,
  searchText,
  filters = [],
  pageSize = 10,
  emptyTitle,
  emptyDescription,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return rows.filter((row) => {
      const matchesSearch = !normalizedSearch || searchText(row).toLocaleLowerCase().includes(normalizedSearch);
      const matchesFilters = filters.every((filter) => {
        const selected = selectedFilters[String(filter.key)];
        return !selected || String(row[filter.key]) === selected;
      });
      return matchesSearch && matchesFilters;
    });
  }, [filters, rows, search, searchText, selectedFilters]);

  const pageCount = Math.ceil(filteredRows.length / pageSize);
  const visibleRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize);

  function updateSearch(value: string) {
    setSearch(value);
    setPage(0);
  }

  function updateFilter(key: string, value: string) {
    setSelectedFilters((current) => ({ ...current, [key]: value }));
    setPage(0);
  }

  return (
    <div className="data-table">
      <div className="table-toolbar">
        <label className="search-control">
          <span className="visually-hidden">Search {ariaLabel.toLocaleLowerCase()}</span>
          <ConsoleIcon name="search" size={16} />
          <input
            type="search"
            value={search}
            onChange={(event) => updateSearch(event.target.value)}
            placeholder={`Search ${ariaLabel.toLocaleLowerCase()}`}
          />
        </label>
        {filters.map((filter) => (
          <label className="filter-control" key={String(filter.key)}>
            <span className="visually-hidden">Filter by {filter.label}</span>
            <select
              value={selectedFilters[String(filter.key)] ?? ""}
              onChange={(event) => updateFilter(String(filter.key), event.target.value)}
            >
              <option value="">All {filter.label.toLocaleLowerCase()}s</option>
              {filter.options.map((option) => (
                <option value={option.value} key={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        ))}
        <span className="table-result-count" aria-live="polite">
          {filteredRows.length} {filteredRows.length === 1 ? "result" : "results"}
        </span>
      </div>

      <div className="table-scroll">
        <table aria-label={ariaLabel}>
          <thead>
            <tr>{columns.map((column) => <th key={column.key} scope="col">{column.header}</th>)}</tr>
          </thead>
          <tbody>
            {visibleRows.length ? visibleRows.map((row, index) => (
              <tr key={rowKey ? rowKey(row) : index}>{columns.map((column) => <td key={column.key}>{column.render(row)}</td>)}</tr>
            )) : (
              <tr>
                <td colSpan={columns.length}>
                  <div className="table-empty-state">
                    <div className="empty-state-icon"><ConsoleIcon name="zones" size={22} /></div>
                    <strong>{search || Object.values(selectedFilters).some(Boolean) ? `No matching ${ariaLabel.toLocaleLowerCase()}` : emptyTitle}</strong>
                    <p>{search || Object.values(selectedFilters).some(Boolean) ? "Change your search or clear the selected filters." : emptyDescription}</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav className="pagination" aria-label={`${ariaLabel} pages`}>
        <span>
          {filteredRows.length === 0
            ? "0 items"
            : `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, filteredRows.length)} of ${filteredRows.length}`}
        </span>
        <div className="pagination-actions">
          <button type="button" className="secondary-button compact-button" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button>
          <button type="button" className="secondary-button compact-button" disabled={pageCount === 0 || page >= pageCount - 1} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}>Next</button>
        </div>
      </nav>
    </div>
  );
}
