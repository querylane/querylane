"use client";

import { create } from "@bufbuild/protobuf";
import { toast } from "@ui-sdk/react/toast";
import { useEffect, useRef, useState } from "react";
import type { SortColumn } from "react-data-grid";
import { formatLastFetchedLabel } from "@/features/data-explorer/last-fetched-label";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { serializeTableFilterSearch } from "@/features/data-explorer/table-data/filters/search";
import type { FetchFullCell } from "@/features/data-explorer/table-data/full-cell-resolver";
import { READ_CELL_MAX_BYTES } from "@/features/data-explorer/table-data/full-cell-resolver";
import { serializeSortSearch } from "@/features/data-explorer/table-data/table-data-query";
import type { RefreshIntervalMs } from "@/features/user-settings/refresh-settings";
import { useRefreshSettingsStore } from "@/features/user-settings/refresh-settings";
import { useReadCellValueMutation } from "@/hooks/api/table-data/cell";
import { observeTask } from "@/lib/background-task";
import { ReadCellValueRequestSchema } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const reportAutoRefreshError = (error: unknown) => {
  toast.error("Auto refresh failed", {
    description:
      error instanceof Error
        ? error.message
        : "Refresh the table manually to try again.",
  });
};

const useAutoRefresh = ({
  dataUpdatedAt,
  intervalMs,
  isFetching,
  onRefresh,
}: {
  dataUpdatedAt: number;
  intervalMs: RefreshIntervalMs;
  isFetching: boolean;
  onRefresh: () => Promise<unknown> | undefined;
}) => {
  const [manualRefreshAt, setManualRefreshAt] = useState(0);
  const refreshRef = useRef(onRefresh);
  const timerEpochMs = Math.max(dataUpdatedAt, manualRefreshAt);

  const keepRefreshHandlerCurrent = function keepRefreshHandlerCurrent() {
    refreshRef.current = onRefresh;
  };

  useEffect(keepRefreshHandlerCurrent);

  const scheduleAutoRefresh = function scheduleAutoRefresh() {
    let timeoutId: number | undefined;

    if (intervalMs !== null && !isFetching) {
      const startAt = timerEpochMs > 0 ? timerEpochMs : Date.now();
      const remaining = Math.max(0, startAt + intervalMs - Date.now());

      timeoutId = globalThis.window.setTimeout(() => {
        setManualRefreshAt(Date.now());

        observeTask(refreshRef.current(), reportAutoRefreshError);
      }, remaining);
    }

    return () => {
      globalThis.window.clearTimeout(timeoutId);
    };
  };

  useEffect(scheduleAutoRefresh, [intervalMs, isFetching, timerEpochMs]);

  const refreshNow = async () => {
    setManualRefreshAt(Date.now());

    return await refreshRef.current();
  };

  return {
    refreshNow,
  };
};

const useDataGridRefreshState = ({
  dataUpdatedAt,
  enabled,
  isFetching,
  refetch,
}: {
  dataUpdatedAt: number;
  enabled: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown> | undefined;
}) => {
  const refreshIntervalMs = useRefreshSettingsStore(
    (state) => state.refreshIntervalMs
  );

  const autoRefresh = useAutoRefresh({
    dataUpdatedAt,
    intervalMs: enabled ? refreshIntervalMs : null,
    isFetching,
    onRefresh: refetch,
  });

  return {
    lastFetchedLabel: formatLastFetchedLabel(dataUpdatedAt),
    refreshNow: autoRefresh.refreshNow,
  };
};

const navigationStateKey = ({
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
}) =>
  `${name}:${currentPageIndex}:${pageSize}:${
    serializeTableFilterSearch({ logic: filterLogic, rules: filterRules }) ?? ""
  }:${serializeSortSearch(sortColumns) ?? ""}`;

const useReadCellValueFetcher = (name: string) => {
  const readCellValue = useReadCellValueMutation();

  return (async (fullValueToken) => {
    const response = await readCellValue.mutateAsync(
      create(ReadCellValueRequestSchema, {
        fullValueToken,
        maxBytes: READ_CELL_MAX_BYTES,
        name,
      })
    );

    return response.value;
  }) satisfies FetchFullCell;
};

export { navigationStateKey, useDataGridRefreshState, useReadCellValueFetcher };
