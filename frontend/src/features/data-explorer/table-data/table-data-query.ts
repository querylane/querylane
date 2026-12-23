import { useEffect } from "react";
import type { SortColumn } from "react-data-grid";
import type { FilterColumnMeta } from "@/features/data-explorer/table-data/filters/column-operators";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import { filterStateForColumnNames } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { buildRowFilter } from "@/features/data-explorer/table-data/filters/predicate";
import {
  parseTableFilterSearchResult,
  serializeTableFilterSearch,
} from "@/features/data-explorer/table-data/filters/search";
import { getInvalidFilterRules } from "@/features/data-explorer/table-data/filters/validation";
import { useTableDataController } from "@/features/data-explorer/table-data/use-table-data-controller";
import { useListTableColumnsQuery } from "@/hooks/api/table/structure";
import { useReadRowsQuery } from "@/hooks/api/table-data/rows";
import { QUERY_STALE_TIME } from "@/lib/query/defaults";
import { isNonEmptyString } from "@/lib/value-guards";

interface TableDataSearchState {
  filterSearch?: string | undefined;
  sortSearch?: string | undefined;
}

interface UseTableDataQueryArgs extends TableDataSearchState {
  active: boolean;
  name: string;
  onFilterSearchChange: (next: string | undefined) => void;
  onPageSizeChange: (next: number) => void;
  onSortSearchChange: (next: string | undefined) => void;
  pageSize: number;
  selectedColumns?: readonly string[] | undefined;
}

const SORT_COLUMN_KEY_QUERY_META_PATTERN = /[&=+]/gu;
const HEX_RADIX = 16;
const FILTER_SEARCH_ERROR_ID = "filter-search";

const encodeQueryMetaCharacter = (value: string) =>
  `%${(value.codePointAt(0) ?? 0).toString(HEX_RADIX).toUpperCase()}`;

const decodeSortColumnKey = (value: string) => {
  const querySafeValue = value.replaceAll(
    SORT_COLUMN_KEY_QUERY_META_PATTERN,
    encodeQueryMetaCharacter
  );

  return new URLSearchParams(`column=${querySafeValue}`).get("column") ?? "";
};

const hasInvalidSortSeparator = (separator: number, valueLength: number) =>
  separator <= 0 || separator === valueLength - 1;

const parseSortSearch = (value: string | undefined) => {
  if (!isNonEmptyString(value)) {
    return [] satisfies SortColumn[];
  }

  const seen = new Set<string>();
  const parsed: SortColumn[] = [];

  for (const part of value.split(",")) {
    const raw = part.trim();

    if (!raw) {
      continue;
    }

    const separator = raw.lastIndexOf(":");

    if (hasInvalidSortSeparator(separator, raw.length)) {
      continue;
    }

    const columnKey = decodeSortColumnKey(raw.slice(0, separator).trim());

    const direction = raw
      .slice(separator + 1)
      .trim()
      .toUpperCase();

    if (
      !columnKey ||
      seen.has(columnKey) ||
      (direction !== "ASC" && direction !== "DESC")
    ) {
      continue;
    }

    seen.add(columnKey);

    parsed.push({ columnKey, direction });
  }

  return parsed;
};

const serializeSortSearch = (sortColumns: readonly SortColumn[]) => {
  const parts = sortColumns.map(
    (sort) =>
      `${encodeURIComponent(sort.columnKey)}:${sort.direction.toLowerCase()}`
  );

  return parts.length > 0 ? parts.join(",") : undefined;
};

const filterSortColumnsForNames = (
  sortColumns: readonly SortColumn[],
  columnNames: readonly string[]
) => {
  const allowed = new Set(columnNames);

  return sortColumns.filter((sort) => allowed.has(sort.columnKey));
};

const filterSelectedColumnsForNames = (
  selectedColumns: readonly string[],
  columnNames: readonly string[]
) => {
  if (selectedColumns.length === 0) {
    return [] satisfies string[];
  }

  const allowed = new Set(columnNames);

  const selectedKnownColumns = selectedColumns.filter((column) =>
    allowed.has(column)
  );

  return selectedKnownColumns.length > 0
    ? selectedKnownColumns
    : [...columnNames];
};

const resolveTableDataQueryState = ({
  columnCatalog,
  filterSearch,
  selectedColumns = [],
  sortSearch,
}: {
  columnCatalog?: FilterColumnMeta[] | undefined;
  filterSearch?: string | undefined;
  selectedColumns?: readonly string[] | undefined;
  sortSearch?: string | undefined;
}) => {
  const parsedSortColumns = parseSortSearch(sortSearch);
  const parsedFilterSearch = parseTableFilterSearchResult(filterSearch);
  const parsedFilterState = parsedFilterSearch.state;

  const shouldLoadColumnCatalog =
    selectedColumns.length > 0 ||
    parsedSortColumns.length > 0 ||
    (parsedFilterSearch.ok && parsedFilterState.rules.length > 0);

  const columnNames = columnCatalog?.map((column) => column.columnName);

  const sortColumns = columnNames
    ? filterSortColumnsForNames(parsedSortColumns, columnNames)
    : [];

  const invalidFilterRules = [
    ...(parsedFilterSearch.ok
      ? []
      : [
          {
            id: FILTER_SEARCH_ERROR_ID,
            message: parsedFilterSearch.error,
          },
        ]),
    ...(columnCatalog
      ? getInvalidFilterRules(parsedFilterState.rules, columnCatalog)
      : []),
  ];

  const filterState =
    invalidFilterRules.length === 0 &&
    parsedFilterState.rules.length > 0 &&
    columnNames
      ? filterStateForColumnNames(parsedFilterState, columnNames)
      : parsedFilterState;

  return {
    filterColumns: columnCatalog ?? [],
    filterLogic: filterState.logic,
    filterRules: filterState.rules,
    invalidFilterRules,
    normalizedFilterSearch:
      invalidFilterRules.length > 0
        ? filterSearch
        : serializeTableFilterSearch(filterState),
    normalizedSortSearch: serializeSortSearch(sortColumns),
    selectedColumns: columnNames
      ? filterSelectedColumnsForNames(selectedColumns, columnNames)
      : [...selectedColumns],
    shouldLoadColumnCatalog,
    sortColumns,
  } satisfies {
    filterColumns: FilterColumnMeta[];
    filterLogic: TableFilterLogic;
    filterRules: TableFilterRule[];
    invalidFilterRules: {
      id: string;
      message: string;
    }[];
    normalizedFilterSearch?: string | undefined;
    normalizedSortSearch?: string | undefined;
    selectedColumns: string[];
    shouldLoadColumnCatalog: boolean;
    sortColumns: SortColumn[];
  };
};

const useTableDataQuery = ({
  active,
  filterSearch,
  name,
  onFilterSearchChange,
  onPageSizeChange,
  onSortSearchChange,
  pageSize,
  selectedColumns = [],
  sortSearch,
}: UseTableDataQueryArgs) => {
  const parsed = resolveTableDataQueryState({
    filterSearch,
    selectedColumns,
    sortSearch,
  });

  const columnCatalog = useListTableColumnsQuery(
    { parent: name },
    {
      enabled: active && parsed.shouldLoadColumnCatalog,
      refetchOnWindowFocus: false,
      retry: false,
      staleTime: QUERY_STALE_TIME.static,
    }
  );

  const queryState = resolveTableDataQueryState({
    columnCatalog: columnCatalog.data?.columns.map((column) => ({
      columnName: column.columnName,
      dataType: column.dataType,
      rawType: column.rawType,
    })),
    filterSearch,
    selectedColumns,
    sortSearch,
  });

  const filter = buildRowFilter(
    queryState.filterRules,
    queryState.filterColumns,
    queryState.filterLogic
  );

  const controller = useTableDataController({
    filter,
    name,
    onPageSizeChange,
    onSortColumnsChange: (next) => {
      onSortSearchChange(serializeSortSearch(next));
    },
    pageSize,
    selectedColumns: queryState.selectedColumns,
    sortColumns: queryState.sortColumns,
  });

  const rowsQuery = useReadRowsQuery(controller.request, {
    enabled:
      active &&
      !(
        (queryState.shouldLoadColumnCatalog &&
          columnCatalog.data === undefined &&
          !columnCatalog.isError) ||
        columnCatalog.error
      ) &&
      queryState.invalidFilterRules.length === 0,
    keepPreviousData: true,
  });

  const normalizeSortSearch = function normalizeSortSearch() {
    if (
      (queryState.shouldLoadColumnCatalog && !columnCatalog.data) ||
      queryState.normalizedSortSearch === sortSearch
    ) {
      return;
    }

    onSortSearchChange(queryState.normalizedSortSearch);
  };

  useEffect(normalizeSortSearch, [
    columnCatalog.data,
    onSortSearchChange,
    queryState.normalizedSortSearch,
    queryState.shouldLoadColumnCatalog,
    sortSearch,
  ]);

  const normalizeFilterSearch = function normalizeFilterSearch() {
    if (
      (queryState.shouldLoadColumnCatalog && !columnCatalog.data) ||
      queryState.normalizedFilterSearch === filterSearch
    ) {
      return;
    }

    onFilterSearchChange(queryState.normalizedFilterSearch);
  };

  useEffect(normalizeFilterSearch, [
    columnCatalog.data,
    filterSearch,
    onFilterSearchChange,
    queryState.normalizedFilterSearch,
    queryState.shouldLoadColumnCatalog,
  ]);

  const refetch = async () => {
    if (columnCatalog.error) {
      return await columnCatalog.refetch();
    }

    return rowsQuery.isEnabled ? await rowsQuery.refetch() : undefined;
  };

  return {
    columnCatalog: columnCatalog.data?.columns ?? [],
    controller,
    error: columnCatalog.error ?? null,
    filterLogic: queryState.filterLogic,
    filterRules: queryState.filterRules,
    invalidFilterRules: queryState.invalidFilterRules,
    isLoading:
      queryState.shouldLoadColumnCatalog &&
      columnCatalog.data === undefined &&
      !columnCatalog.isError,
    refetch,
    rowsQuery,
  };
};

export type { TableDataSearchState };

export {
  parseSortSearch,
  resolveTableDataQueryState,
  serializeSortSearch,
  useTableDataQuery,
};
