"use client";

import { useState, useSyncExternalStore } from "react";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import type { CellSelectionSummary } from "@/components/data-grid/table-data-grid/selection/summary";
import { getCellSelectionSummary } from "@/components/data-grid/table-data-grid/selection/summary";

const pluralizedCount = (
  count: number,
  singular: string,
  plural = `${singular}s`
) => `${count.toLocaleString()} ${count === 1 ? singular : plural}`;

const getCellSelectionLiveLabel = (summary: CellSelectionSummary) => {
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
};

const CellSelectionLiveStatus = ({
  cellSelectionStore,
}: {
  cellSelectionStore: CellSelectionStore;
}) => {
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
    <output aria-label="Cell selection" aria-live="polite" className="sr-only">
      {liveLabel}
    </output>
  );
};

export { CellSelectionLiveStatus };
