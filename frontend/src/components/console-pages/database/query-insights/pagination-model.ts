"use client";

import type { PageSize } from "@/lib/pagination";

type QueryPageSize = PageSize;

const queryPageCount = (totalRows: number, pageSize: number) =>
  Math.max(1, Math.ceil(totalRows / pageSize));

const queryPaginationRange = ({
  pageIndex,
  pageSize,
  totalRows,
}: {
  pageIndex: number;
  pageSize: number;
  totalRows: number;
}) => {
  const start = pageIndex * pageSize + 1;
  const end = Math.min((pageIndex + 1) * pageSize, totalRows);

  return { end, start };
};

export type { QueryPageSize };

export { queryPageCount, queryPaginationRange };
