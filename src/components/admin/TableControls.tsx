"use client";

import { useEffect, useMemo, useState } from "react";

export function useTablePagination<T>(rows: T[], getSearchText: (row: T) => string, initialPageSize = 50) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => getSearchText(row).toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, query]);

  useEffect(() => {
    setPage(1);
  }, [query, pageSize]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  return { query, setQuery, page: safePage, setPage, pageSize, setPageSize, filtered, paged, total, totalPages };
}

export function TableToolbar({
  query,
  onQueryChange,
  pageSize,
  onPageSizeChange,
  page,
  totalPages,
  total,
  onPrev,
  onNext,
  placeholder = "Search...",
}: {
  query: string;
  onQueryChange: (v: string) => void;
  pageSize: number;
  onPageSizeChange: (n: number) => void;
  page: number;
  totalPages: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  placeholder?: string;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/30 px-3 py-2">
      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-[180px] flex-1 rounded-lg border border-zinc-700 bg-black px-3 py-1.5 text-sm text-white outline-none focus:border-brand-orange"
      />
      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
        <label className="flex items-center gap-1">
          Rows
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="rounded-lg border border-zinc-700 bg-black px-2 py-1 text-xs text-white"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
        <span>Showing {start}–{end} of {total}</span>
        <button onClick={onPrev} disabled={page <= 1} className="rounded-lg border border-zinc-700 px-2 py-1 disabled:opacity-40">Prev</button>
        <span>{page} / {totalPages}</span>
        <button onClick={onNext} disabled={page >= totalPages} className="rounded-lg border border-zinc-700 px-2 py-1 disabled:opacity-40">Next</button>
      </div>
    </div>
  );
}
