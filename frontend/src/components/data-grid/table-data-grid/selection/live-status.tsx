"use client";

import { useState, useSyncExternalStore } from "react";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import {
  type CellSelectionSummary,
  getCellSelectionSummary,
} from "@/components/data-grid/table-data-grid/selection/summary";

function pluralizedCount(
  count: number,
  singular: string,
  plural = `${singular}s`
) {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

function getCellSelectionLiveLabel(summary: CellSelectionSummary) {
  if (summary.cellCount === 0) {
    return "Cell selection cleared.";
  }

  if (summary.rangeCount !== 1) {
    return `${pluralizedCount(
      summary.cellCount,
      "cell"
    )} selected in ${pluralizedCount(summary.rangeCount, "range")}.`;
  }

  return `${pluralizedCount(
    summary.cellCount,
    "cell"
  )} selected in ${pluralizedCount(
    summary.rowCount ?? 0,
    "row"
  )} by ${pluralizedCount(summary.columnCount ?? 0, "column")}.`;
}

function CellSelectionLiveStatus({
  cellSelectionStore,
}: {
  cellSelectionStore: CellSelectionStore;
}) {
  const state = useSyncExternalStore(
    cellSelectionStore.subscribe,
    cellSelectionStore.getState,
    cellSelectionStore.getState
  );

  const summary = getCellSelectionSummary(state);
  const [hasHadSelection, setHasHadSelection] = useState(summary.cellCount > 0);

  if (summary.cellCount > 0 && !hasHadSelection) {
    setHasHadSelection(true);
  }

  const liveLabel =
    state.isDragging || (summary.cellCount === 0 && !hasHadSelection)
      ? ""
      : getCellSelectionLiveLabel(summary);

  return (
    <span
      aria-label="Cell selection"
      aria-live="polite"
      className="sr-only"
      role="status"
    >
      {liveLabel}
    </span>
  );
}

export { CellSelectionLiveStatus };
