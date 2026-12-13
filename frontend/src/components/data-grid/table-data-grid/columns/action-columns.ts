import { SELECT_COLUMN_KEY } from "react-data-grid";

const EXPAND_COLUMN_KEY = "\u0000__expandRow";

const EXPAND_COLUMN_WIDTH = 30;

const ROW_NUMBER_KEY = "\u0000__rowNumber";

const ROW_NUMBER_COLUMN_WIDTH = 56;

const SELECT_COLUMN_WIDTH = 30;

/**
 * Leading columns that carry grid affordances rather than result values:
 * they are frozen first, never join a cell selection, and never export.
 */
function isGridActionColumnKey(columnKey: string) {
  return (
    columnKey === SELECT_COLUMN_KEY ||
    columnKey === EXPAND_COLUMN_KEY ||
    columnKey === ROW_NUMBER_KEY
  );
}

export {
  EXPAND_COLUMN_KEY,
  EXPAND_COLUMN_WIDTH,
  isGridActionColumnKey,
  ROW_NUMBER_COLUMN_WIDTH,
  ROW_NUMBER_KEY,
  SELECT_COLUMN_WIDTH,
};
