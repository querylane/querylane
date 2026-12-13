"use client";

import { create } from "@bufbuild/protobuf";
import { toast } from "@ui-sdk/react/toast";
import { useEffect, useRef, useState } from "react";
import type { SortColumn } from "react-data-grid";
import { formatLastFetchedLabel } from "@/features/data-explorer/last-fetched-label";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { serializeTableFilterSearch } from "@/features/data-explorer/table-data/filters/search";
import {
  type FetchFullCell,
  READ_CELL_MAX_BYTES,
} from "@/features/data-explorer/table-data/full-cell-resolver";
import { serializeSortSearch } from "@/features/data-explorer/table-data/table-data-query";
import {
  type RefreshIntervalMs,
  useRefreshSettingsStore,
} from "@/features/user-settings/refresh-settings";
import { useReadCellValueMutation } from "@/hooks/api/table-data/cell";
import { ReadCellValueRequestSchema } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

function reportAutoRefreshError(error: unknown) {
  toast.error("Auto refresh failed", {
    description:
      error instanceof Error
        ? error.message
        : "Refresh the table manually to try again.",
  });
}

function useAutoRefresh({
  dataUpdatedAt,
  intervalMs,
  isFetching,
  onRefresh,
}: {
  dataUpdatedAt: number;
  intervalMs: RefreshIntervalMs;
  isFetching: boolean;
  onRefresh: () => Promise<unknown> | undefined;
}) {
  const [manualRefreshAt, setManualRefreshAt] = useState(0);
  const refreshRef = useRef(onRefresh);
  const timerEpochMs = Math.max(dataUpdatedAt, manualRefreshAt);

  useEffect(function keepRefreshHandlerCurrent() {
    refreshRef.current = onRefresh;
  });

  useEffect(
    function scheduleAutoRefresh() {
      if (intervalMs === null || isFetching) {
        return undefined;
      }

      const startAt = timerEpochMs > 0 ? timerEpochMs : Date.now();
      const remaining = Math.max(0, startAt + intervalMs - Date.now());

      const timeoutId = globalThis.window.setTimeout(() => {
        setManualRefreshAt(Date.now());

        Promise.resolve(refreshRef.current()).catch(reportAutoRefreshError);
      }, remaining);

      return (() => {
        globalThis.window.clearTimeout(timeoutId);
      }) satisfies (() => void) | undefined;
    },
    [intervalMs, isFetching, timerEpochMs]
  );

  function refreshNow() {
    setManualRefreshAt(Date.now());

    return refreshRef.current();
  }

  return {
    refreshNow,
  };
}

function useDataGridRefreshState({
  dataUpdatedAt,
  isFetching,
  refetch,
}: {
  dataUpdatedAt: number;
  isFetching: boolean;
  refetch: () => Promise<unknown> | undefined;
}) {
  const refreshIntervalMs = useRefreshSettingsStore(
    (state) => state.refreshIntervalMs
  );

  const autoRefresh = useAutoRefresh({
    dataUpdatedAt,
    intervalMs: refreshIntervalMs,
    isFetching,
    onRefresh: refetch,
  });

  return {
    lastFetchedLabel: formatLastFetchedLabel(dataUpdatedAt),
    refreshNow: autoRefresh.refreshNow,
  };
}

function navigationStateKey({
  currentPageIndex,
  filterLogic,
  filterRules,
  name,
  pageSize,
  sortColumns,
}: {
  currentPageIndex: number;
  filterLogic: TableFilterLogic;
  filterRules: TableFilterRule[];
  name: string;
  pageSize: number;
  sortColumns: SortColumn[];
}) {
  return `${name}:${currentPageIndex}:${pageSize}:${
    serializeTableFilterSearch({ logic: filterLogic, rules: filterRules }) ?? ""
  }:${serializeSortSearch(sortColumns) ?? ""}`;
}

function useReadCellValueFetcher(name: string) {
  const readCellValue = useReadCellValueMutation();

  return (async (fullValueToken) => {
    const awaitedResult1 = await readCellValue.mutateAsync(
      create(ReadCellValueRequestSchema, {
        fullValueToken,
        maxBytes: READ_CELL_MAX_BYTES,
        name,
      })
    );

    return awaitedResult1.value;
  }) satisfies FetchFullCell;
}

export { navigationStateKey, useDataGridRefreshState, useReadCellValueFetcher };
