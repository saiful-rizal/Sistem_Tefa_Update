import React from "react";
import Icon from "./Icon.jsx";

export default function TableToolbar({
  search = "",
  onSearch,
  placeholder = "Cari data...",
  filter,
  onFilter,
  filterLabel = "Filter",
  filters = [],
  dateFrom = "",
  onDateFrom,
  dateTo = "",
  onDateTo,
  sort,
  onSort,
  sorts = [],
  total = 0,
  shown = 0,
}) {
  const hasFilter = filters.length > 0 && filter && filter !== "all";
  const hasDate = Boolean(dateFrom) || Boolean(dateTo);
  const hasSort = sorts.length > 0 && sort && sort !== sorts[0].value;
  const hasActive = Boolean(search.trim()) || hasFilter || hasDate || hasSort;

  const reset = () => {
    if (onSearch) onSearch("");
    if (onFilter) onFilter("all");
    if (onDateFrom) onDateFrom("");
    if (onDateTo) onDateTo("");
    if (onSort && sorts.length > 0) onSort(sorts[0].value);
  };

  return (
    <div className="table-toolbar" role="search">
      <div className="table-search">
        <Icon name="search" size={14} />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearch && onSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        {search && (
          <button type="button" className="table-search-clear" onClick={() => onSearch("")} aria-label="Hapus pencarian">
            <Icon name="close" size={13} />
          </button>
        )}
      </div>

      {(onDateFrom || onDateTo) && (
        <div className="table-date-group">
          <span className="table-filter-label">
            <Icon name="clock" size={13} /> Tanggal
          </span>
          {onDateFrom && (
            <div className="table-date-control">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => onDateFrom(e.target.value)}
                aria-label="Dari tanggal"
                title="Dari tanggal"
              />
            </div>
          )}
          {onDateFrom && onDateTo && <span className="table-date-sep">s/d</span>}
          {onDateTo && (
            <div className="table-date-control">
              <input
                type="date"
                value={dateTo}
                onChange={(e) => onDateTo(e.target.value)}
                aria-label="Sampai tanggal"
                title="Sampai tanggal"
              />
            </div>
          )}
        </div>
      )}

      {filters.length > 0 && onFilter && (
        <div className="table-filter-group">
          <span className="table-filter-label">
            <Icon name="filter" size={13} /> {filterLabel}
          </span>
          <select value={filter} onChange={(e) => onFilter(e.target.value)} aria-label={filterLabel}>
            {filters.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {sorts.length > 0 && onSort && (
        <div className="table-filter-group">
          <span className="table-filter-label">Urutkan</span>
          <select value={sort} onChange={(e) => onSort(e.target.value)} aria-label="Urutkan">
            {sorts.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="table-toolbar-meta">
        <span>
          Menampilkan <b>{shown}</b> dari <b>{total}</b> data
        </span>
        {hasActive && (
          <button type="button" className="text-btn" onClick={reset}>
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
