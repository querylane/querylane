import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useContext, useSyncExternalStore } from "react";
import type { RenderCellProps } from "react-data-grid";
import { Cell } from "react-data-grid";
import { isGridActionColumnKey } from "@/components/data-grid/table-data-grid/columns/action-columns";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import {
  CELL_SELECTION_BOTTOM,
  CELL_SELECTION_LEFT,
  CELL_SELECTION_RIGHT,
  CELL_SELECTION_SELECTED,
  CELL_SELECTION_TOP,
  getCellSelectionAppearance,
} from "@/components/data-grid/table-data-grid/selection/appearance";
import { isCellSelectionInteractiveTarget } from "@/components/data-grid/table-data-grid/selection/interaction";
import { CellSelectionContext } from "./context";

const isDataCell = (columnKey: string) => !isGridActionColumnKey(columnKey);

const hasAppearance = (appearance: string, flag: string) =>
  appearance.includes(flag) ? true : undefined;

const CellSelectionCell = (props: RenderCellProps<GridRow, unknown>) => {
  const cellSelectionStore = useContext(CellSelectionContext);

  const coordinate = {
    columnIndex: props.column.idx,
    rowIndex: props.rowIdx,
  };

  const appearance = useSyncExternalStore(
    cellSelectionStore.subscribe,
    () =>
      isDataCell(props.column.key)
        ? getCellSelectionAppearance(cellSelectionStore.getState(), coordinate)
        : "",
    () => ""
  );

  const isSelected = appearance.includes(CELL_SELECTION_SELECTED);

  const handleMouseEnter = (event: ReactMouseEvent<HTMLDivElement>) => {
    props.onMouseEnter?.(event);

    const state = cellSelectionStore.getState();
    const activeRange = state.isDragging ? state.ranges.at(-1) : undefined;

    if (!(isDataCell(props.column.key) && state.isDragging && activeRange)) {
      return;
    }

    if (
      activeRange.focus.columnIndex !== coordinate.columnIndex ||
      activeRange.focus.rowIndex !== coordinate.rowIndex
    ) {
      globalThis.getSelection()?.removeAllRanges();
    }

    cellSelectionStore.extendTo(coordinate);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    props.onPointerDown?.(event);

    if (
      event.pointerType === "mouse" ||
      event.button !== 0 ||
      !isDataCell(props.column.key) ||
      isCellSelectionInteractiveTarget(event.target, event.currentTarget)
    ) {
      return;
    }

    cellSelectionStore.start(coordinate, {
      additive: event.ctrlKey || event.metaKey,
      extend: event.shiftKey,
    });

    if (event.isTrusted) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  return (
    <Cell
      {...props}
      aria-selected={isSelected || props.isCellActive}
      data-cell-range-active={
        isSelected && props.isCellActive ? true : undefined
      }
      data-cell-range-bottom={hasAppearance(appearance, CELL_SELECTION_BOTTOM)}
      data-cell-range-left={hasAppearance(appearance, CELL_SELECTION_LEFT)}
      data-cell-range-right={hasAppearance(appearance, CELL_SELECTION_RIGHT)}
      data-cell-range-selected={isSelected ? true : undefined}
      data-cell-range-top={hasAppearance(appearance, CELL_SELECTION_TOP)}
      data-cell-selection-column-index={
        isDataCell(props.column.key) ? coordinate.columnIndex : undefined
      }
      data-cell-selection-row-index={
        isDataCell(props.column.key) ? coordinate.rowIndex : undefined
      }
      onMouseEnter={handleMouseEnter}
      onPointerDown={handlePointerDown}
    />
  );
};

export { CellSelectionCell };
