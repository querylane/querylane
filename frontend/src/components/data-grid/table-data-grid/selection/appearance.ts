import type { CellCoordinate } from "./range";
import type { CellSelectionState } from "./store";
import { isCellSelected } from "./summary";

const CELL_SELECTION_SELECTED = "selected";

const CELL_SELECTION_TOP = "top";

const CELL_SELECTION_RIGHT = "right";

const CELL_SELECTION_BOTTOM = "bottom";

const CELL_SELECTION_LEFT = "left";

const getCellSelectionAppearance = (
  state: CellSelectionState,
  coordinate: CellCoordinate
) => {
  if (!isCellSelected(state, coordinate)) {
    return "";
  }

  const appearance = [CELL_SELECTION_SELECTED];

  if (
    !isCellSelected(state, {
      columnIndex: coordinate.columnIndex,
      rowIndex: coordinate.rowIndex - 1,
    })
  ) {
    appearance.push(CELL_SELECTION_TOP);
  }

  if (
    !isCellSelected(state, {
      columnIndex: coordinate.columnIndex + 1,
      rowIndex: coordinate.rowIndex,
    })
  ) {
    appearance.push(CELL_SELECTION_RIGHT);
  }

  if (
    !isCellSelected(state, {
      columnIndex: coordinate.columnIndex,
      rowIndex: coordinate.rowIndex + 1,
    })
  ) {
    appearance.push(CELL_SELECTION_BOTTOM);
  }

  if (
    !isCellSelected(state, {
      columnIndex: coordinate.columnIndex - 1,
      rowIndex: coordinate.rowIndex,
    })
  ) {
    appearance.push(CELL_SELECTION_LEFT);
  }

  return appearance.join(" ");
};

export {
  CELL_SELECTION_BOTTOM,
  CELL_SELECTION_LEFT,
  CELL_SELECTION_RIGHT,
  CELL_SELECTION_SELECTED,
  CELL_SELECTION_TOP,
  getCellSelectionAppearance,
};
