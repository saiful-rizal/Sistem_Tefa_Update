import React, { useState, useEffect, useMemo } from "react";

export function usePagination(items, defaultPageSize = 5) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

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
    setPageSize(Number(nextSize));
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

export default function TablePagination({
  page = 1,
  totalPages = 1,
  total = 0,
  pageSize = 5,
  onPageChange,
  onPageSizeChange,
  pageSizes = [5, 10, 20, 50],
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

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
              {pageSizes.map((s) => (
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
