import type { CellCoordinate } from "@/components/data-grid/table-data-grid/selection/range";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";

const CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE = 32;

const CELL_SELECTION_AUTO_SCROLL_MAX_STEP = 18;

const CELL_SELECTION_CELL_SELECTOR =
  "[data-cell-selection-column-index][data-cell-selection-row-index]";

const getCellSelectionAutoScrollDelta = (
  position: number,
  start: number,
  end: number
) => {
  if (position < start + CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE) {
    return -Math.ceil(
      (Math.min(
        CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE,
        start + CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE - position
      ) /
        CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE) *
        CELL_SELECTION_AUTO_SCROLL_MAX_STEP
    );
  }

  if (position > end - CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE) {
    return Math.ceil(
      (Math.min(
        CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE,
        position - (end - CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE)
      ) /
        CELL_SELECTION_AUTO_SCROLL_EDGE_SIZE) *
        CELL_SELECTION_AUTO_SCROLL_MAX_STEP
    );
  }

  return 0;
};

const getCellCoordinateFromElement = (cell: HTMLElement) => {
  const { cellSelectionColumnIndex, cellSelectionRowIndex } = cell.dataset;
  const columnIndex = Number(cellSelectionColumnIndex);
  const rowIndex = Number(cellSelectionRowIndex);

  return Number.isNaN(columnIndex) || Number.isNaN(rowIndex)
    ? undefined
    : ({ columnIndex, rowIndex } satisfies CellCoordinate | undefined);
};

const getCellSelectionAutoScroll = (
  grid: HTMLElement,
  pointerPosition: { clientX: number; clientY: number }
) => {
  const bounds = grid.getBoundingClientRect();

  return {
    left: getCellSelectionAutoScrollDelta(
      pointerPosition.clientX,
      bounds.left,
      bounds.right
    ),
    top: getCellSelectionAutoScrollDelta(
      pointerPosition.clientY,
      bounds.top,
      bounds.bottom
    ),
  };
};

const cellCoordinatesEqual = (first: CellCoordinate, second: CellCoordinate) =>
  first.columnIndex === second.columnIndex &&
  first.rowIndex === second.rowIndex;

const extendCellSelectionToElement = ({
  cell,
  cellSelectionStore,
  gridRoot,
}: {
  cell: HTMLElement | null | undefined;
  cellSelectionStore: CellSelectionStore;
  gridRoot: HTMLElement;
}) => {
  if (!cell) {
    return;
  }

  if (!gridRoot.contains(cell)) {
    return;
  }

  const coordinate = getCellCoordinateFromElement(cell);

  if (!coordinate) {
    return;
  }

  const focus = cellSelectionStore.getState().ranges.at(-1)?.focus;

  if (focus && !cellCoordinatesEqual(focus, coordinate)) {
    globalThis.getSelection()?.removeAllRanges();
  }

  cellSelectionStore.extendTo(coordinate);
};

const hasAutoScrollDelta = (delta: { left: number; top: number }) =>
  delta.left !== 0 || delta.top !== 0;

const runCellSelectionAutoScroll = ({
  cellSelectionStore,
  extendSelectionAtPoint,
  grid,
  pointerPosition,
}: {
  cellSelectionStore: CellSelectionStore;
  extendSelectionAtPoint: (clientX: number, clientY: number) => void;
  grid: HTMLElement;
  pointerPosition: { clientX: number; clientY: number };
}) => {
  if (!cellSelectionStore.getState().isDragging) {
    return false;
  }

  const delta = getCellSelectionAutoScroll(grid, pointerPosition);

  if (!hasAutoScrollDelta(delta)) {
    return false;
  }

  const previousScroll = {
    left: grid.scrollLeft,
    top: grid.scrollTop,
  };

  grid.scrollBy(delta);

  const didScroll =
    grid.scrollLeft !== previousScroll.left ||
    grid.scrollTop !== previousScroll.top;

  if (!didScroll) {
    return false;
  }

  extendSelectionAtPoint(pointerPosition.clientX, pointerPosition.clientY);

  return true;
};

export {
  CELL_SELECTION_CELL_SELECTOR,
  extendCellSelectionToElement,
  runCellSelectionAutoScroll,
};
