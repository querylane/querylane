import type {
  CellKeyboardEvent,
  CellKeyDownArgs,
  CellMouseArgs,
  CellMouseEvent,
} from "react-data-grid";
import { isGridActionColumnKey } from "@/components/data-grid/table-data-grid/columns/action-columns";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import { isCellSelectionInteractiveTarget } from "@/components/data-grid/table-data-grid/selection/interaction";
import {
  clearCellSelectionWithKeyboard,
  clearNativeTextSelection,
  getCellKeyboardDestination,
  isSelectableDataColumn,
  selectAllCellsWithKeyboard,
  stopCellKeyboardEvent,
} from "@/components/data-grid/table-data-grid/selection/navigation";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import type { SelectionActions } from "@/components/data-grid/table-data-grid/selection/use-actions";

interface ContextMenuState {
  columnKey: string;
  left: number;
  returnFocusTo: HTMLElement;
  row: GridRow;
  top: number;
}

const buildCellInteractionHandlers = ({
  cellSelectionStore,
  contextMenu,
  dataColumnCount,
  dataColumnStart,
  rowCount,
  selectionActions,
  setContextMenu,
}: {
  cellSelectionStore: CellSelectionStore;
  contextMenu: ContextMenuState | null;
  dataColumnCount: number;
  dataColumnStart: number;
  rowCount: number;
  selectionActions: SelectionActions;
  setContextMenu: (next: ContextMenuState | null) => void;
}) => {
  const handleCellMouseDown = (
    args: CellMouseArgs<GridRow>,
    event: CellMouseEvent
  ) => {
    if (
      event.button !== 0 ||
      !isSelectableDataColumn(args.column.key) ||
      isCellSelectionInteractiveTarget(event.target, event.currentTarget)
    ) {
      return;
    }

    cellSelectionStore.start(
      {
        columnIndex: args.column.idx,
        rowIndex: args.rowIdx,
      },
      {
        additive: event.ctrlKey || event.metaKey,
        extend: event.shiftKey,
      }
    );
  };

  const handleCellKeyDown = (
    args: CellKeyDownArgs<GridRow>,
    event: CellKeyboardEvent
  ) => {
    if (
      args.mode !== "ACTIVE" ||
      args.column === undefined ||
      args.row === undefined ||
      !isSelectableDataColumn(args.column.key)
    ) {
      return;
    }

    if (clearCellSelectionWithKeyboard(cellSelectionStore, event)) {
      return;
    }

    if (
      selectAllCellsWithKeyboard({
        cellSelectionStore,
        dataColumnCount,
        dataColumnStart,
        event,
        rowCount,
      })
    ) {
      return;
    }

    const next = getCellKeyboardDestination({
      columnIndex: args.column.idx,
      dataColumnCount,
      dataColumnStart,
      event,
      rowCount,
      rowIndex: args.rowIdx,
    });

    if (next === undefined) {
      return;
    }

    stopCellKeyboardEvent(event);

    clearNativeTextSelection();

    cellSelectionStore.start(next, { extend: event.shiftKey });

    cellSelectionStore.end();

    args.setActivePosition(
      { idx: next.columnIndex, rowIdx: next.rowIndex },
      { shouldFocus: true }
    );
  };

  const handleCellContextMenu = (
    args: CellMouseArgs<GridRow>,
    event: CellMouseEvent
  ) => {
    if (isGridActionColumnKey(args.column.key)) {
      return;
    }

    event.preventGridDefault();

    event.preventDefault();

    setContextMenu({
      columnKey: args.column.key,
      left: event.clientX,
      returnFocusTo: event.currentTarget,
      row: args.row,
      top: event.clientY,
    });
  };

  const handleContextMenuCopyCell = () => {
    if (!contextMenu) {
      return;
    }

    selectionActions.copyCellValue(contextMenu.row, contextMenu.columnKey);
  };

  const handleContextMenuCopyRow = () => {
    if (!contextMenu) {
      return;
    }

    selectionActions.copyRowValues(contextMenu.row);
  };

  const handleContextMenuCopyRowAsSql = () => {
    if (!contextMenu) {
      return;
    }

    selectionActions.copyRowAsSqlInsert(contextMenu.row);
  };

  return {
    handleCellContextMenu,
    handleCellKeyDown,
    handleCellMouseDown,
    handleContextMenuCopyCell,
    handleContextMenuCopyRow,
    handleContextMenuCopyRowAsSql,
  };
};

export type { ContextMenuState };

export { buildCellInteractionHandlers };
