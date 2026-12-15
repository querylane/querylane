import type {
  CellCoordinate,
  CellSelectionBounds,
  CellSelectionRange,
} from "./range";
import { coordinatesEqual, normalizeLatestCellSelectionRange } from "./range";

interface CellSelectionState {
  isDragging: boolean;
  ranges: readonly CellSelectionRange[];
}

interface StartCellSelectionOptions {
  additive?: boolean;
  extend?: boolean;
}

interface CellSelectionStore {
  clear: () => void;
  end: () => void;
  extendTo: (coordinate: CellCoordinate) => void;
  getState: () => CellSelectionState;
  selectAll: (bounds: CellSelectionBounds) => void;
  start: (
    coordinate: CellCoordinate,
    options?: StartCellSelectionOptions
  ) => void;
  subscribe: (listener: () => void) => () => void;
}

const EMPTY_CELL_SELECTION_STATE: CellSelectionState = {
  isDragging: false,
  ranges: [],
};

const createCellSelectionStore = () => {
  let state = EMPTY_CELL_SELECTION_STATE;
  const listeners = new Set<() => void>();

  const setState = (nextState: CellSelectionState) => {
    state = nextState;

    for (const listener of listeners) {
      listener();
    }
  };

  const clear = () => {
    if (state.ranges.length === 0 && !state.isDragging) {
      return;
    }

    setState(EMPTY_CELL_SELECTION_STATE);
  };

  return {
    clear,
    end() {
      if (!state.isDragging) {
        return;
      }

      setState({
        ...state,
        isDragging: false,
        ranges: normalizeLatestCellSelectionRange(state.ranges),
      });
    },
    extendTo(coordinate) {
      if (!state.isDragging) {
        return;
      }

      const activeRangeIndex = state.ranges.length - 1;
      const activeRange = state.ranges[activeRangeIndex];

      if (
        activeRange === undefined ||
        coordinatesEqual(activeRange.focus, coordinate)
      ) {
        return;
      }

      setState({
        ...state,
        ranges: state.ranges.map((range, index) =>
          index === activeRangeIndex ? { ...range, focus: coordinate } : range
        ),
      });
    },
    getState() {
      return state;
    },
    selectAll(bounds) {
      if (bounds.left > bounds.right || bounds.top > bounds.bottom) {
        clear();

        return;
      }

      setState({
        isDragging: false,
        ranges: [
          {
            anchor: {
              columnIndex: bounds.left,
              rowIndex: bounds.top,
            },
            focus: {
              columnIndex: bounds.right,
              rowIndex: bounds.bottom,
            },
          },
        ],
      });
    },
    start(coordinate, options = {}) {
      if (options.extend === true && state.ranges.length > 0) {
        const activeRangeIndex = state.ranges.length - 1;
        const activeRange = state.ranges[activeRangeIndex];

        if (activeRange === undefined) {
          return;
        }

        setState({
          isDragging: true,
          ranges: state.ranges.map((range, index) =>
            index === activeRangeIndex
              ? { ...activeRange, focus: coordinate }
              : range
          ),
        });

        return;
      }

      const nextRange = { anchor: coordinate, focus: coordinate };

      const ranges =
        options.additive === true ? [...state.ranges, nextRange] : [nextRange];

      setState({
        isDragging: true,
        ranges,
      });
    },
    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  } satisfies CellSelectionStore;
};

export type { CellSelectionState, CellSelectionStore };

export { createCellSelectionStore };
