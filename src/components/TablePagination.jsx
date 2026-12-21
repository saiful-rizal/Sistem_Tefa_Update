import React, { useState, useEffect, useMemo } from "react";

export function usePagination(items, defaultPageSize = 100) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(Math.min(100, defaultPageSize));

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const paged = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const changePageSize = (nextSize) => {
    setPageSize(Math.min(100, Number(nextSize)));
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize: changePageSize,
    total,
    totalPages,
    paged,
    resetPage: () => setPage(1),
  };
}

function flattenRows(children, rows = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      flattenRows(child.props.children, rows);
    } else if (child.type === "tr") {
      rows.push(child);
    }
  });
  return rows;
}

export function PaginatedTable({ children }) {
  const table = React.Children.only(children);
  const tableChildren = React.Children.toArray(table.props.children);
  const bodies = tableChildren.filter((child) => React.isValidElement(child) && child.type === "tbody");
  const rows = bodies.flatMap((body) => flattenRows(body.props.children));
  const pagination = usePagination(rows, 100);
  let rowOffset = 0;

  const visibleTableChildren = React.Children.map(table.props.children, (child) => {
    if (!React.isValidElement(child) || child.type !== "tbody") return child;
    const bodyRows = flattenRows(child.props.children);
    const bodyStart = rowOffset;
    rowOffset += bodyRows.length;
    const pageStart = (pagination.page - 1) * pagination.pageSize;
    const pageEnd = pageStart + pagination.pageSize;
    const visibleRows = bodyRows.slice(
      Math.max(0, pageStart - bodyStart),
      Math.max(0, Math.min(bodyRows.length, pageEnd - bodyStart)),
    );
    return React.cloneElement(child, undefined, visibleRows);
  });
  const visibleTable = React.cloneElement(table, undefined, visibleTableChildren);

  return (
    <>
      <div className="data-table-wrap">{visibleTable}</div>
      {rows.length > pagination.pageSize && (
        <TablePagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setPage}
        />
      )}
    </>
  );
}

export default function TablePagination({
  page = 1,
  totalPages = 1,
  total = 0,
  pageSize = 5,
  onPageChange,
  onPageSizeChange,
  pageSizes = [5, 10, 20, 50, 100],
}) {
  const safePageSize = Math.min(100, pageSize);
  const availablePageSizes = pageSizes.filter((size) => size <= 100);
  const start = total === 0 ? 0 : (page - 1) * safePageSize + 1;
  const end = Math.min(total, page * safePageSize);

  const pageNumbers = [];
  const maxBtns = 5;
  let from = Math.max(1, page - 2);
  let to = Math.min(totalPages, from + maxBtns - 1);
  if (to - from < maxBtns - 1) from = Math.max(1, to - maxBtns + 1);
  for (let i = from; i <= to; i += 1) pageNumbers.push(i);

  return (
    <div className="table-pagination" role="navigation" aria-label="Navigasi halaman tabel">
      <div className="tp-info">
        <span>
          Menampilkan <b>{start}–{end}</b> dari <b>{total}</b> data
        </span>
        {onPageSizeChange && (
          <label className="tp-size">
            Baris:
            <select value={pageSize} onChange={(e) => onPageSizeChange(Number(e.target.value))}>
              {availablePageSizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="tp-controls">
        <button
          type="button"
          className="tp-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
        >
          ‹ Sebelumnya
        </button>
        {pageNumbers.map((n) => (
          <button
            key={n}
            type="button"
            className={"tp-btn tp-num" + (n === page ? " active" : "")}
            onClick={() => onPageChange(n)}
            aria-current={n === page ? "page" : undefined}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          className="tp-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
        >
          Berikutnya ›
        </button>
      </div>
    </div>
  );
}
