import { toast } from "@ui-sdk/react/toast";
import { getGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import {
  writeClipboard,
  writeClipboardDeferred,
} from "@/components/data-grid/table-data-grid/cell/clipboard";
import {
  type GridRow,
  ROW_KEY_FIELD,
} from "@/components/data-grid/table-data-grid/grid-row-model";
import { formatCellForClipboard } from "@/features/data-explorer/table-data/export/cell-value";
import type { SelectedRow } from "@/features/data-explorer/table-data/export/columns";
import type { ExportResult } from "@/features/data-explorer/table-data/export/selection-formatters";
import {
  cellNeedsFullValue,
  type FetchFullCell,
  resolveFullCell,
} from "@/features/data-explorer/table-data/full-cell-resolver";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const MAX_SELECTION_FULL_VALUE_FETCHES = 100;

function collectSelectedRows({
  resultColumns,
  rows,
  selectedRows,
}: {
  resultColumns: TableResultColumn[];
  rows: GridRow[];
  selectedRows: ReadonlySet<string>;
}) {
  if (selectedRows.size === 0) {
    return [] satisfies SelectedRow[];
  }

  const collected: SelectedRow[] = [];

  for (const row of rows) {
    if (!selectedRows.has(row[ROW_KEY_FIELD])) {
      continue;
    }

    const cells = new Map<string, TableCell | undefined>();

    for (const column of resultColumns) {
      cells.set(column.columnName, getGridCell(row, column));
    }

    collected.push({ cells });
  }

  return collected;
}

function reportTruncatedExport(result: ExportResult & { ok: false }) {
  const rowWord = result.truncatedRowCount === 1 ? "row" : "rows";

  toast.error(
    `Can't export ${result.truncatedRowCount} selected ${rowWord} with truncated values`,
    {
      description:
        "Open the row drawer to fetch full cell values, or narrow your selection.",
    }
  );
}

function copyCellValue({
  columnKey,
  fetchFullCell,
  resultColumns,
  row,
}: {
  columnKey: string;
  fetchFullCell: FetchFullCell;
  resultColumns: TableResultColumn[];
  row: GridRow;
}) {
  const meta = resultColumns.find((column) => column.columnName === columnKey);

  if (!meta) {
    return;
  }

  const cell = getGridCell(row, meta);

  if (cell === undefined) {
    return;
  }

  if (cellNeedsFullValue(cell)) {
    writeClipboardDeferred(async () =>
      formatCellForClipboard(await resolveFullCell(cell, fetchFullCell))
    );

    return;
  }

  writeClipboard(formatCellForClipboard(cell));
}

function copyRowValues(
  row: GridRow,
  resultColumns: TableResultColumn[],
  fetchFullCell: FetchFullCell
) {
  const cells = resultColumns.map((meta) => getGridCell(row, meta));

  if (cells.some((value) => cellNeedsFullValue(value))) {
    writeClipboardDeferred(async () => {
      const resolved = await Promise.all(
        cells.map((cell) => resolveFullCell(cell, fetchFullCell))
      );

      return resolved.map((value) => formatCellForClipboard(value)).join("\t");
    });

    return;
  }

  writeClipboard(
    cells.map((value) => formatCellForClipboard(value)).join("\t")
  );
}

function countCellsNeedingFullValue(rows: SelectedRow[]) {
  let count = 0;

  for (const row of rows) {
    for (const cell of row.cells.values()) {
      if (cellNeedsFullValue(cell)) {
        count += 1;
      }
    }
  }

  return count;
}

export {
  collectSelectedRows,
  copyCellValue,
  copyRowValues,
  countCellsNeedingFullValue,
  MAX_SELECTION_FULL_VALUE_FETCHES,
  reportTruncatedExport,
};
