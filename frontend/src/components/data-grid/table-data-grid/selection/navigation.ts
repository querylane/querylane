import type { CellKeyboardEvent } from "react-data-grid";
import { isGridActionColumnKey } from "@/components/data-grid/table-data-grid/columns/action-columns";
import type { CellCoordinate } from "@/components/data-grid/table-data-grid/selection/range";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";

const DATA_GRID_HEADER_ROW_HEIGHT = 36;
const DATA_GRID_ROW_HEIGHT = 32;
const DEFAULT_PAGE_NAVIGATION_ROW_COUNT = 10;

const CELL_ARROW_MOVEMENT: Readonly<Partial<Record<string, CellCoordinate>>> = {
  ArrowDown: { columnIndex: 0, rowIndex: 1 },
  ArrowLeft: { columnIndex: -1, rowIndex: 0 },
  ArrowRight: { columnIndex: 1, rowIndex: 0 },
  ArrowUp: { columnIndex: 0, rowIndex: -1 },
};

const getPageNavigationRowCount = (event: CellKeyboardEvent) => {
  const grid = event.currentTarget.closest<HTMLElement>(".rdg");

  if (!grid || grid.clientHeight <= DATA_GRID_HEADER_ROW_HEIGHT) {
    return DEFAULT_PAGE_NAVIGATION_ROW_COUNT;
  }

  return Math.max(
    1,
    Math.floor(
      (grid.clientHeight - DATA_GRID_HEADER_ROW_HEIGHT) / DATA_GRID_ROW_HEIGHT
    )
  );
};

const getArrowNavigationDestination = ({
  columnIndex,
  dataColumnStart,
  delta,
  lastColumnIndex,
  lastRowIndex,
  moveToGridEdge,
  rowIndex,
}: {
  columnIndex: number;
  dataColumnStart: number;
  delta: CellCoordinate;
  lastColumnIndex: number;
  lastRowIndex: number;
  moveToGridEdge: boolean;
  rowIndex: number;
}) => {
  const destination = {
    columnIndex: columnIndex + delta.columnIndex,
    rowIndex: rowIndex + delta.rowIndex,
  };

  if (!moveToGridEdge) {
    return destination;
  }

  if (delta.columnIndex < 0) {
    destination.columnIndex = dataColumnStart;
  } else if (delta.columnIndex > 0) {
    destination.columnIndex = lastColumnIndex;
  }

  if (delta.rowIndex < 0) {
    destination.rowIndex = 0;
  } else if (delta.rowIndex > 0) {
    destination.rowIndex = lastRowIndex;
  }

  return destination;
};

const clampCellNavigationDestination = (
  coordinate: CellCoordinate,
  bounds: {
    dataColumnStart: number;
    lastColumnIndex: number;
    lastRowIndex: number;
  }
) => {
  const { dataColumnStart, lastColumnIndex, lastRowIndex } = bounds;

  return {
    columnIndex: Math.min(
      lastColumnIndex,
      Math.max(dataColumnStart, coordinate.columnIndex)
    ),
    rowIndex: Math.min(lastRowIndex, Math.max(0, coordinate.rowIndex)),
  } satisfies CellCoordinate;
};

const getCellKeyboardDestination = ({
  columnIndex,
  dataColumnCount,
  dataColumnStart,
  event,
  rowCount,
  rowIndex,
}: {
  columnIndex: number;
  dataColumnCount: number;
  dataColumnStart: number;
  event: CellKeyboardEvent;
  rowCount: number;
  rowIndex: number;
}) => {
  const bounds = {
    dataColumnStart,
    lastColumnIndex: dataColumnStart + dataColumnCount - 1,
    lastRowIndex: rowCount - 1,
  };

  const destination = event.altKey
    ? undefined
    : getUnclampedKeyboardDestination({
        columnIndex,
        event,
        rowIndex,
        ...bounds,
      });

  return destination
    ? clampCellNavigationDestination(destination, bounds)
    : undefined;
};

const getUnclampedKeyboardDestination = ({
  columnIndex,
  dataColumnStart,
  event,
  lastColumnIndex,
  lastRowIndex,
  rowIndex,
}: {
  columnIndex: number;
  dataColumnStart: number;
  event: CellKeyboardEvent;
  lastColumnIndex: number;
  lastRowIndex: number;
  rowIndex: number;
}) => {
  const moveToGridEdge = event.ctrlKey || event.metaKey;

  switch (event.key) {
    case "Home": {
      return {
        columnIndex: dataColumnStart,
        rowIndex: moveToGridEdge ? 0 : rowIndex,
      };
    }
    case "End": {
      return {
        columnIndex: lastColumnIndex,
        rowIndex: moveToGridEdge ? lastRowIndex : rowIndex,
      };
    }
    case "PageUp": {
      return {
        columnIndex,
        rowIndex: rowIndex - getPageNavigationRowCount(event),
      };
    }
    case "PageDown": {
      return {
        columnIndex,
        rowIndex: rowIndex + getPageNavigationRowCount(event),
      };
    }
    default: {
      const delta = CELL_ARROW_MOVEMENT[event.key];

      return delta === undefined
        ? undefined
        : getArrowNavigationDestination({
            columnIndex,
            dataColumnStart,
            delta,
            lastColumnIndex,
            lastRowIndex,
            moveToGridEdge,
            rowIndex,
          });
    }
  }
};

const isSelectableDataColumn = (columnKey: string) =>
  !isGridActionColumnKey(columnKey);

const stopCellKeyboardEvent = (event: CellKeyboardEvent) => {
  event.preventDefault();

  event.preventGridDefault();
};

const clearNativeTextSelection = () => {
  globalThis.window.getSelection()?.removeAllRanges();
};

const clearCellSelectionWithKeyboard = (
  cellSelectionStore: CellSelectionStore,
  event: CellKeyboardEvent
) => {
  if (
    event.key !== "Escape" ||
    cellSelectionStore.getState().ranges.length === 0
  ) {
    return false;
  }

  stopCellKeyboardEvent(event);

  cellSelectionStore.clear();

  return true;
};

const selectAllCellsWithKeyboard = ({
  cellSelectionStore,
  dataColumnCount,
  dataColumnStart,
  event,
  rowCount,
}: {
  cellSelectionStore: CellSelectionStore;
  dataColumnCount: number;
  dataColumnStart: number;
  event: CellKeyboardEvent;
  rowCount: number;
}) => {
  if (
    event.key.toLowerCase() !== "a" ||
    !(event.ctrlKey || event.metaKey) ||
    event.altKey
  ) {
    return false;
  }

  stopCellKeyboardEvent(event);

  clearNativeTextSelection();

  cellSelectionStore.selectAll({
    bottom: rowCount - 1,
    left: dataColumnStart,
    right: dataColumnStart + dataColumnCount - 1,
    top: 0,
  });

  return true;
};

export {
  clearCellSelectionWithKeyboard,
  clearNativeTextSelection,
  getCellKeyboardDestination,
  isSelectableDataColumn,
  selectAllCellsWithKeyboard,
  stopCellKeyboardEvent,
};
