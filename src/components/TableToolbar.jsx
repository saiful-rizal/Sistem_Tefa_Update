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
  total = 0,
  shown = 0,
}) {
  const hasActive = Boolean(search.trim()) || (filters.length > 0 && filter && filter !== "all");
  const reset = () => {
    if (onSearch) onSearch("");
    if (onFilter) onFilter("all");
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
