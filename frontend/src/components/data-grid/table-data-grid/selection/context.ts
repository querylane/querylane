import { createContext } from "react";
import { type CellSelectionStore, createCellSelectionStore } from "./store";

const EMPTY_CELL_SELECTION_STORE = createCellSelectionStore();

const CellSelectionContext = createContext<CellSelectionStore>(
  EMPTY_CELL_SELECTION_STORE
);

export { CellSelectionContext };
