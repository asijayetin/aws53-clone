"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ConsoleIcon } from "./ConsoleIcon";

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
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
  isSelectable?: (row: T) => boolean;
  searchText: (row: T) => string;
  searchPlaceholder?: string;
  filters?: DataFilter<T>[];
  pageSize?: number;
  emptyTitle: string;
  emptyDescription: string;
  selection?: { selectedIds: string[]; onChange: (ids: string[]) => void };
  toolbarActions?: ReactNode;
}

export function DataTable<T>({
  ariaLabel,
  rows,
  columns,
  rowKey,
  isSelectable,
  searchText,
  searchPlaceholder,
  filters = [],
  pageSize: initialPageSize = 10,
  emptyTitle,
  emptyDescription,
  selection,
  toolbarActions,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [sortState, setSortState] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const matched = rows.filter((row) => {
      const matchesSearch = !normalizedSearch || searchText(row).toLocaleLowerCase().includes(normalizedSearch);
      const matchesFilters = filters.every((filter) => {
        const selected = selectedFilters[String(filter.key)];
        return !selected || String(row[filter.key]) === selected;
      });
      return matchesSearch && matchesFilters;
    });

    if (!sortState) return matched;
    const col = columns.find((column) => column.key === sortState.key);
    if (!col?.sortValue) return matched;
    const getSortValue = col.sortValue;
    return [...matched].sort((a, b) => {
      const va = getSortValue(a);
      const vb = getSortValue(b);
      let cmp = 0;
      if (typeof va === "number" && typeof vb === "number") cmp = va - vb;
      else cmp = String(va).localeCompare(String(vb));
      return sortState.direction === "asc" ? cmp : -cmp;
    });
  }, [columns, filters, rows, search, searchText, selectedFilters, sortState]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visibleRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const selectableRows = isSelectable ? visibleRows.filter(isSelectable) : visibleRows;
  const visibleIds = rowKey ? selectableRows.map(rowKey) : [];
  const selected = new Set(selection?.selectedIds ?? []);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  function toggleVisibleSelection(checked: boolean) {
    if (!selection) return;
    const next = new Set(selection.selectedIds);
    for (const id of visibleIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    selection.onChange([...next]);
  }

  function toggleRowSelection(id: string, checked: boolean) {
    if (!selection) return;
    const next = new Set(selection.selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    selection.onChange([...next]);
  }

  function updateSearch(value: string) {
    setSearch(value);
    setPage(0);
  }

  function updateFilter(key: string, value: string) {
    setSelectedFilters((current) => ({ ...current, [key]: value }));
    setPage(0);
  }

  function toggleSort(key: string) {
    setSortState((current) => {
      if (!current || current.key !== key) return { key, direction: "asc" };
      if (current.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  }

  return (
    <div className="data-table">
      <div className="table-toolbar">
        <div className="table-toolbar-left">
          <label className="search-control">
            <span className="visually-hidden">Search {ariaLabel.toLocaleLowerCase()}</span>
            <ConsoleIcon name="search" size={15} />
            <input
              type="search"
              value={search}
              onChange={(event) => updateSearch(event.target.value)}
              placeholder={searchPlaceholder ?? "Filter records by property or value"}
            />
          </label>
          {filters.map((filter) => (
            <label className="filter-control" key={String(filter.key)}>
              <span className="visually-hidden">Filter by {filter.label}</span>
              <select
                value={selectedFilters[String(filter.key)] ?? ""}
                onChange={(event) => updateFilter(String(filter.key), event.target.value)}
              >
                <option value="">{filter.label}</option>
                {filter.options.map((option) => (
                  <option value={option.value} key={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          ))}
          {toolbarActions}
        </div>

        <div className="table-toolbar-right">
          <nav className="table-inline-pagination" aria-label={`${ariaLabel} pages`}>
            <button
              type="button"
              className="pagination-arrow-btn"
              aria-label="Previous page"
              disabled={safePage <= 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
            >
              ‹
            </button>
            <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>{safePage + 1}</span>
            <button
              type="button"
              className="pagination-arrow-btn"
              aria-label="Next page"
              disabled={filteredRows.length === 0 || safePage >= pageCount - 1}
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
            >
              ›
            </button>
          </nav>

          <div className="header-dropdown-wrap">
            <button
              type="button"
              className={`table-gear-btn${prefsOpen ? " active" : ""}`}
              aria-label="Table preferences"
              aria-expanded={prefsOpen}
              title="Preferences"
              onClick={() => setPrefsOpen((open) => !open)}
            >
              <ConsoleIcon name="settings" size={16} />
            </button>
            {prefsOpen ? (
              <div className="header-popover" role="dialog" aria-label="Table preferences" style={{ minWidth: 200 }}>
                <div className="header-popover-section">
                  <p className="header-popover-title">Page size</p>
                  <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                    {[10, 25, 50].map((size) => (
                      <button
                        key={size}
                        type="button"
                        className={`ttl-preset-btn${pageSize === size ? " active" : ""}`}
                        onClick={() => {
                          setPageSize(size);
                          setPage(0);
                          setPrefsOpen(false);
                        }}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="table-scroll">
        <table aria-label={ariaLabel}>
          <thead>
            <tr>
              {selection ? (
                <th className="selection-cell" scope="col">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    disabled={visibleIds.length === 0}
                    aria-label={`Select visible ${ariaLabel.toLocaleLowerCase()}`}
                    onChange={(event) => toggleVisibleSelection(event.target.checked)}
                  />
                </th>
              ) : null}
              {columns.map((column) => {
                const isSorted = sortState?.key === column.key;
                return (
                  <th key={column.key} scope="col">
                    {column.sortValue ? (
                      <button
                        type="button"
                        className="th-sortable"
                        onClick={() => toggleSort(column.key)}
                      >
                        <span>{column.header}</span>
                        <span className={`th-sort-caret${isSorted ? " active" : ""}`} aria-hidden="true">
                          {isSorted && sortState?.direction === "desc" ? "▲" : "▼"}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length ? (
              visibleRows.map((row, index) => {
                const key = rowKey ? rowKey(row) : String(index);
                const isRowSelected = rowKey ? selected.has(key) : false;
                return (
                  <tr key={key} className={isRowSelected ? "row-selected" : undefined}>
                    {selection && rowKey ? (
                      <td className="selection-cell">
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          disabled={isSelectable ? !isSelectable(row) : false}
                          aria-label={`Select ${ariaLabel.toLocaleLowerCase()} row ${index + 1}`}
                          onChange={(event) => toggleRowSelection(key, event.target.checked)}
                        />
                      </td>
                    ) : null}
                    {columns.map((column) => (
                      <td key={column.key}>{column.render(row)}</td>
                    ))}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={columns.length + (selection ? 1 : 0)}>
                  <div className="table-empty-state">
                    <div className="empty-state-icon">
                      <ConsoleIcon name="zones" size={20} />
                    </div>
                    <strong>{search || Object.values(selectedFilters).some(Boolean) ? `No matching ${ariaLabel.toLocaleLowerCase()}` : emptyTitle}</strong>
                    <p>{search || Object.values(selectedFilters).some(Boolean) ? "Change your search or clear the selected filters." : emptyDescription}</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span>
          {filteredRows.length === 0
            ? "0 items"
            : `Showing ${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, filteredRows.length)} of ${filteredRows.length}`}
        </span>
        {pageCount > 1 ? (
          <div className="pagination-actions">
            <button
              type="button"
              className="neutral-button compact-button"
              disabled={safePage <= 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="neutral-button compact-button"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
            >
              Next
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
