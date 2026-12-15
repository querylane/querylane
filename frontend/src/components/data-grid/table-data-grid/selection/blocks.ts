import type { Column } from "react-data-grid";
import { getGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import { isGridActionColumnKey } from "@/components/data-grid/table-data-grid/columns/action-columns";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import type { CellSelectionClipboardField } from "@/components/data-grid/table-data-grid/selection/clipboard-format";
import { formatCellSelectionForClipboard } from "@/components/data-grid/table-data-grid/selection/clipboard-format";
import type { CellSelectionRange } from "@/components/data-grid/table-data-grid/selection/range";
import { getCellSelectionBounds } from "@/components/data-grid/table-data-grid/selection/range";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import { formatCellForClipboard } from "@/features/data-explorer/table-data/export/cell-value";
import { cellNeedsFullValue } from "@/features/data-explorer/table-data/full-cell-resolver";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const NON_FORMULA_CELL_VALUE_CASES: ReadonlySet<string> = new Set([
  "boolValue",
  "doubleValue",
  "int64Value",
  "nullValue",
  "numericValue",
]);

type CellSelectionBlocks = (TableCell | undefined)[][][];

const getDisplayedDataColumnKeys = (columns: Column<GridRow>[]) => {
  const dataColumns = columns.filter(
    (column) => !isGridActionColumnKey(column.key)
  );

  return [
    ...dataColumns.filter((column) => column.frozen === true),
    ...dataColumns.filter(
      (column) => column.frozen !== true && column.frozen !== "end"
    ),
    ...dataColumns.filter((column) => column.frozen === "end"),
  ].map((column) => column.key);
};

const collectCellSelectionBlocks = ({
  cellSelectionStore,
  dataColumnKeys,
  dataColumnStart,
  resultColumns,
  rows,
}: {
  cellSelectionStore: CellSelectionStore;
  dataColumnKeys: string[];
  dataColumnStart: number;
  resultColumns: TableResultColumn[];
  rows: GridRow[];
}) => {
  const resultColumnByName = new Map(
    resultColumns.map((column) => [column.columnName, column])
  );

  const lastColumnIndex = dataColumnStart + dataColumnKeys.length - 1;
  const lastRowIndex = rows.length - 1;

  const blocks: CellSelectionBlocks = [];

  for (const range of cellSelectionStore.getState().ranges) {
    const block = collectCellSelectionBlock({
      dataColumnKeys,
      dataColumnStart,
      lastColumnIndex,
      lastRowIndex,
      range,
      resultColumnByName,
      rows,
    });

    if (block.length > 0 && (block[0]?.length ?? 0) > 0) {
      blocks.push(block);
    }
  }

  return blocks;
};

const collectCellSelectionBlock = ({
  dataColumnKeys,
  dataColumnStart,
  lastColumnIndex,
  lastRowIndex,
  range,
  resultColumnByName,
  rows,
}: {
  dataColumnKeys: string[];
  dataColumnStart: number;
  lastColumnIndex: number;
  lastRowIndex: number;
  range: CellSelectionRange;
  resultColumnByName: Map<string, TableResultColumn>;
  rows: GridRow[];
}) => {
  const bounds = getCellSelectionBounds(range);

  const selectedRows = rows.slice(
    Math.max(0, bounds.top),
    Math.min(lastRowIndex, bounds.bottom) + 1
  );

  const left = Math.max(dataColumnStart, bounds.left);
  const right = Math.min(lastColumnIndex, bounds.right);

  if (left > right) {
    return [] satisfies CellSelectionBlocks[number];
  }

  const selectedColumnKeys = dataColumnKeys.slice(
    left - dataColumnStart,
    right - dataColumnStart + 1
  );

  return selectedRows.map((row) =>
    selectedColumnKeys.map((columnKey) => {
      const resultColumn = resultColumnByName.get(columnKey);

      return resultColumn === undefined
        ? undefined
        : getGridCell(row, resultColumn);
    })
  );
};

const countCellsNeedingFullValueInBlocks = (blocks: CellSelectionBlocks) => {
  let count = 0;

  for (const block of blocks) {
    for (const row of block) {
      for (const cell of row) {
        if (cellNeedsFullValue(cell)) {
          count += 1;
        }
      }
    }
  }

  return count;
};

const formatCellSelectionBlocks = (blocks: CellSelectionBlocks) =>
  formatCellSelectionForClipboard(
    blocks.map((block) =>
      block.map((row) =>
        row.map(
          (cell) =>
            ({
              neutralizeFormula:
                cell?.value?.kind.case !== undefined &&
                !NON_FORMULA_CELL_VALUE_CASES.has(cell.value.kind.case),
              text: formatCellForClipboard(cell),
            }) satisfies CellSelectionClipboardField
        )
      )
    )
  );

export type { CellSelectionBlocks };

export {
  collectCellSelectionBlocks,
  countCellsNeedingFullValueInBlocks,
  formatCellSelectionBlocks,
  getDisplayedDataColumnKeys,
};
