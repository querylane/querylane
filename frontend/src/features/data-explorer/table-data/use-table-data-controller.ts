import { create, toJsonString } from "@bufbuild/protobuf";
import { useState } from "react";
import type { SortColumn } from "react-data-grid";
import type {
  ReadRowsRequest,
  RowFilter,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  CellValueMode,
  ReadRowsRequestSchema,
  RowCountMode,
  RowFilterSchema,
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
  setPageSize: (next: number) => void;
  setSortColumns: (next: SortColumn[]) => void;
  sortColumns: SortColumn[];
}

interface PageTokenState {
  currentPageIndex: number;
  queryShapeKey: string;
  tokens: string[];
}

const toRowOrder = (column: SortColumn) =>
  create(RowOrderSchema, {
    column: column.columnKey,
    direction:
      column.direction === "ASC"
        ? RowOrder_Direction.ASC
        : RowOrder_Direction.DESC,
  });

const useTableDataController = ({
  name,
  filter,
  onPageSizeChange,
  onSortColumnsChange,
  pageSize,
  selectedColumns = [],
  sortColumns,
}: UseTableDataControllerArgs) => {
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

  const setSortColumns = (next: SortColumn[]) => {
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
  };

  const setPageSize = (next: number) => {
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
  };

  const goNext = (token: string) => {
    if (!token) {
      return;
    }

    const fromIndex = activePageTokenState.currentPageIndex;

    setPageTokenState((prev) => {
      const base =
        prev.queryShapeKey === queryShapeKey
          ? prev
          : resetPageTokenState(queryShapeKey);

      const tokens = pushPageToken(base.tokens, fromIndex, token);

      if (tokens === base.tokens) {
        return base;
      }

      return {
        currentPageIndex: fromIndex + 1,
        queryShapeKey,
        tokens,
      };
    });
  };

  const goPrev = () => {
    setPageTokenState((prev) => {
      const base =
        prev.queryShapeKey === queryShapeKey
          ? prev
          : resetPageTokenState(queryShapeKey);

      return {
        ...base,
        currentPageIndex: Math.max(0, base.currentPageIndex - 1),
      };
    });
  };

  return {
    currentPageIndex: activePageTokenState.currentPageIndex,
    goNext,
    goPrev,
    pageSize,
    request,
    setPageSize,
    setSortColumns,
    sortColumns,
  } satisfies TableDataController;
};

const buildQueryShapeKey = ({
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
}) => {
  const sortKey = sortColumns
    .map((sort) => `${sort.columnKey}:${sort.direction}`)
    .join(",");

  const filterKey = filter ? toJsonString(RowFilterSchema, filter) : "";

  const projectionKey =
    selectedColumns.length > 0
      ? `\u0000${JSON.stringify(selectedColumns)}`
      : "";

  return `${name}\u0000${sortKey}\u0000${filterKey}\u0000${pageSize}${projectionKey}`;
};

const resetPageTokenState = (queryShapeKey: string) =>
  ({
    currentPageIndex: 0,
    queryShapeKey,
    tokens: INITIAL_TOKEN_STACK,
  }) satisfies PageTokenState;

const pushPageToken = (prev: string[], fromIndex: number, token: string) => {
  if (prev[fromIndex + 1] === token) {
    return prev;
  }

  const next = prev.slice(0, fromIndex + 1);

  next.push(token);

  return next;
};

export { MAX_SORT_COLUMNS, pushPageToken, useTableDataController };
