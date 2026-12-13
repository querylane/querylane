"use client";

import { isPageSize, type PageSize } from "@/lib/pagination";

type QueryPageSize = PageSize;

function queryPageCount(totalRows: number, pageSize: number) {
  return Math.max(1, Math.ceil(totalRows / pageSize));
}

function queryPageSizeFromValue(value: string) {
  const pageSize = Number.parseInt(value, 10);

  return isPageSize(pageSize) ? pageSize : null;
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

export { queryPageCount, queryPageSizeFromValue, queryPaginationRange };
