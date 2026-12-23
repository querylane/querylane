import { create, toJsonString } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { useState } from "react";
import type { SortColumn } from "react-data-grid";
import { BadRequestSchema } from "@/protogen/google/rpc/error_details_pb";
import {
  CellValueMode,
  type ReadRowsRequest,
  ReadRowsRequestSchema,
  RowCountMode,
  type RowFilter,
  RowFilterSchema,
  type RowOrder,
  RowOrder_Direction,
  RowOrderSchema,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const MAX_SORT_COLUMNS = 8;
const INITIAL_TOKEN_STACK = [""];

interface UseTableDataControllerArgs {
  filter?: RowFilter | undefined;
  name: string;
  onPageSizeChange: (next: number) => void;
  onSortColumnsChange: (next: SortColumn[]) => void;
  pageSize: number;
  selectedColumns?: readonly string[] | undefined;
  sortColumns: SortColumn[];
}

interface TableDataController {
  currentPageIndex: number;
  goNext: (token: string) => void;
  goPrev: () => void;
  pageSize: number;
  request: ReadRowsRequest;
  resetPagination: () => void;
  setPageSize: (next: number) => void;
  setSortColumns: (next: SortColumn[]) => void;
  sortColumns: SortColumn[];
}

interface PageTokenState {
  currentPageIndex: number;
  queryShapeKey: string;
  tokens: string[];
}

function toRowOrder(column: SortColumn): RowOrder {
  return create(RowOrderSchema, {
    column: column.columnKey,
    direction:
      column.direction === "ASC"
        ? RowOrder_Direction.ASC
        : RowOrder_Direction.DESC,
  });
}

function useTableDataController({
  name,
  filter,
  onPageSizeChange,
  onSortColumnsChange,
  pageSize,
  selectedColumns = [],
  sortColumns,
}: UseTableDataControllerArgs): TableDataController {
  const queryShapeKey = buildQueryShapeKey({
    name,
    sortColumns,
    filter,
    pageSize,
    selectedColumns,
  });
  const [pageTokenState, setPageTokenState] = useState<PageTokenState>(() =>
    resetPageTokenState(queryShapeKey)
  );
  const activePageTokenState =
    pageTokenState.queryShapeKey === queryShapeKey
      ? pageTokenState
      : resetPageTokenState(queryShapeKey);
  if (pageTokenState.queryShapeKey !== queryShapeKey) {
    setPageTokenState(activePageTokenState);
  }

  const orderBy = sortColumns.map((value) => toRowOrder(value));

  const request = create(ReadRowsRequestSchema, {
    cellValueMode: CellValueMode.PREVIEW,
    ...(filter ? { filter } : {}),
    name,
    orderBy,
    pageSize,
    pageToken:
      activePageTokenState.tokens[activePageTokenState.currentPageIndex] ?? "",
    rowCountMode: RowCountMode.ESTIMATE,
    selectedColumns: [...selectedColumns],
  });

  function setSortColumns(next: SortColumn[]) {
    const clamped = next.slice(-MAX_SORT_COLUMNS);
    onSortColumnsChange(clamped);
    setPageTokenState(
      resetPageTokenState(
        buildQueryShapeKey({
          name,
          sortColumns: clamped,
          filter,
          pageSize,
          selectedColumns,
        })
      )
    );
  }

  function setPageSize(next: number) {
    onPageSizeChange(next);
    setPageTokenState(
      resetPageTokenState(
        buildQueryShapeKey({
          name,
          sortColumns,
          filter,
          pageSize: next,
          selectedColumns,
        })
      )
    );
  }

  function goNext(token: string) {
    if (!token) {
      return;
    }
    const fromIndex = activePageTokenState.currentPageIndex;
    setPageTokenState(function pushTokenForShape(prev) {
      const base =
        prev.queryShapeKey === queryShapeKey
          ? prev
          : resetPageTokenState(queryShapeKey);
      if (base.currentPageIndex !== fromIndex) {
        return prev;
      }
      const tokens = pushPageToken(base.tokens, fromIndex, token);
      return {
        currentPageIndex: fromIndex + 1,
        queryShapeKey,
        tokens,
      };
    });
  }

  function goPrev() {
    const fromIndex = activePageTokenState.currentPageIndex;
    if (fromIndex <= 0) {
      return;
    }
    setPageTokenState(function movePrevForShape(prev) {
      const base =
        prev.queryShapeKey === queryShapeKey
          ? prev
          : resetPageTokenState(queryShapeKey);
      if (base.currentPageIndex !== fromIndex || base.currentPageIndex <= 0) {
        return prev;
      }
      return {
        ...base,
        currentPageIndex: fromIndex - 1,
      };
    });
  }

  function resetPagination() {
    setPageTokenState(function resetTokensForShape(prev) {
      if (
        prev.queryShapeKey === queryShapeKey &&
        prev.currentPageIndex === 0 &&
        prev.tokens === INITIAL_TOKEN_STACK
      ) {
        return prev;
      }
      return resetPageTokenState(queryShapeKey);
    });
  }

  return {
    currentPageIndex: activePageTokenState.currentPageIndex,
    goNext,
    goPrev,
    pageSize,
    request,
    resetPagination,
    setPageSize,
    setSortColumns,
    sortColumns,
  };
}

function buildQueryShapeKey({
  name,
  sortColumns,
  filter,
  pageSize,
  selectedColumns,
}: {
  name: string;
  sortColumns: readonly SortColumn[];
  filter: RowFilter | undefined;
  pageSize: number;
  selectedColumns: readonly string[];
}) {
  const sortKey = sortColumns
    .map((sort) => `${sort.columnKey}:${sort.direction}`)
    .join(",");
  const filterKey = filter ? toJsonString(RowFilterSchema, filter) : "";
  const projectionKey =
    selectedColumns.length > 0
      ? `\u0000${JSON.stringify(selectedColumns)}`
      : "";
  return `${name}\u0000${sortKey}\u0000${filterKey}\u0000${pageSize}${projectionKey}`;
}

function resetPageTokenState(queryShapeKey: string): PageTokenState {
  return {
    currentPageIndex: 0,
    queryShapeKey,
    tokens: INITIAL_TOKEN_STACK,
  };
}

function pushPageToken(
  prev: string[],
  fromIndex: number,
  token: string
): string[] {
  if (prev[fromIndex + 1] === token) {
    return prev;
  }
  const next = prev.slice(0, fromIndex + 1);
  next.push(token);
  return next;
}

function isInvalidPageTokenError(error: unknown): boolean {
  if (!(error instanceof ConnectError) || error.code !== Code.InvalidArgument) {
    return false;
  }
  for (const badRequest of error.findDetails(BadRequestSchema)) {
    for (const violation of badRequest.fieldViolations) {
      if (violation.field === "page_token" || violation.field === "pageToken") {
        return true;
      }
    }
  }
  return false;
}

export {
  isInvalidPageTokenError,
  MAX_SORT_COLUMNS,
  pushPageToken,
  useTableDataController,
};
