"use client";

import type { PageSize } from "@/lib/pagination";

type QueryPageSize = PageSize;

function queryPageCount(totalRows: number, pageSize: number) {
  return Math.max(1, Math.ceil(totalRows / pageSize));
}

function queryPaginationRange({
  pageIndex,
  pageSize,
  totalRows,
}: {
  pageIndex: number;
  pageSize: number;
  totalRows: number;
}) {
  const start = pageIndex * pageSize + 1;
  const end = Math.min((pageIndex + 1) * pageSize, totalRows);

  return { end, start };
}

export type { QueryPageSize };

export { queryPageCount, queryPaginationRange };
