import type { CellCoordinate } from "./range";
import { getCellSelectionBounds } from "./range";
import type { CellSelectionState } from "./store";

interface CellSelectionSummary {
  cellCount: number;
  columnCount: number | undefined;
  rangeCount: number;
  rowCount: number | undefined;
}

const isCellSelected = (
  state: CellSelectionState,
  coordinate: CellCoordinate
) =>
  state.ranges.some((range) => {
    const bounds = getCellSelectionBounds(range);

    return (
      coordinate.columnIndex >= bounds.left &&
      coordinate.columnIndex <= bounds.right &&
      coordinate.rowIndex >= bounds.top &&
      coordinate.rowIndex <= bounds.bottom
    );
  });

const getCellSelectionSummary = (state: CellSelectionState) => {
  const bounds = state.ranges.map(getCellSelectionBounds);
  const activeBounds = bounds.length === 1 ? bounds[0] : undefined;

  return {
    cellCount: bounds.reduce(
      (count, rangeBounds) =>
        count +
        (rangeBounds.right - rangeBounds.left + 1) *
          (rangeBounds.bottom - rangeBounds.top + 1),
      0
    ),
    columnCount:
      activeBounds === undefined
        ? undefined
        : activeBounds.right - activeBounds.left + 1,
    rangeCount: bounds.length,
    rowCount:
      activeBounds === undefined
        ? undefined
        : activeBounds.bottom - activeBounds.top + 1,
  } satisfies CellSelectionSummary;
};

export type { CellSelectionSummary };

export { getCellSelectionSummary, isCellSelected };
