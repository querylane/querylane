import { toast } from "@ui-sdk/react/toast";
import type { ClipboardEvent } from "react";
import type { CellCopyArgs, Column } from "react-data-grid";
import { getGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import {
  writeClipboard,
  writeClipboardDeferred,
} from "@/components/data-grid/table-data-grid/cell/clipboard";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import type { CellSelectionBlocks } from "@/components/data-grid/table-data-grid/selection/blocks";
import {
  collectCellSelectionBlocks,
  countCellsNeedingFullValueInBlocks,
  formatCellSelectionBlocks,
  getDisplayedDataColumnKeys,
} from "@/components/data-grid/table-data-grid/selection/blocks";
import { hasActiveTextSelectionInsideGrid } from "@/components/data-grid/table-data-grid/selection/clipboard-target";
import {
  collectSelectedRows,
  copyCellValue,
  copyRowValues,
  countCellsNeedingFullValue,
  MAX_SELECTION_FULL_VALUE_FETCHES,
  reportTruncatedExport,
} from "@/components/data-grid/table-data-grid/selection/copy";
import type { CellSelectionStore } from "@/components/data-grid/table-data-grid/selection/store";
import type { SelectedRow } from "@/features/data-explorer/table-data/export/columns";
import type { ExportFormat } from "@/features/data-explorer/table-data/export/file-details";
import { buildExport } from "@/features/data-explorer/table-data/export/selection-formatters";
import type { FetchFullCell } from "@/features/data-explorer/table-data/full-cell-resolver";
import {
  cellNeedsFullValue,
  resolveFullCell,
  resolveRowCells,
} from "@/features/data-explorer/table-data/full-cell-resolver";
import { observeTask } from "@/lib/background-task";
import { downloadBlob } from "@/lib/download-blob";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const useSelectionActions = ({
  cellSelectionStore,
  columns,
  dataColumnStart,
  fetchFullCell,
  resourceName,
  resultColumns,
  rows,
  selectedRows,
  setSelectedRows,
}: {
  cellSelectionStore: CellSelectionStore;
  columns: Column<GridRow>[];
  dataColumnStart: number;
  /** Resolves truncated previews; omit when results are never truncated. */
  fetchFullCell?: FetchFullCell | undefined;
  /** Table resource name: export file names and the INSERT target. */
  resourceName: string;
  resultColumns: TableResultColumn[];
  rows: GridRow[];
  selectedRows: ReadonlySet<string>;
  setSelectedRows: (next: ReadonlySet<string>) => void;
}) => {
  const clearSelection = () => {
    setSelectedRows(new Set());
  };

  const selected = () =>
    collectSelectedRows({ resultColumns, rows, selectedRows });

  const resolveSelectedRows = async (selectedForExport: SelectedRow[]) =>
    await Promise.all(
      selectedForExport.map(async (row) => ({
        cells: await resolveRowCells(row.cells, fetchFullCell),
      }))
    );

  const resolveCellSelectionBlocks = async (blocks: CellSelectionBlocks) =>
    await Promise.all(
      blocks.map(
        async (block) =>
          await Promise.all(
            block.map(
              async (row) =>
                await Promise.all(
                  row.map(
                    async (cell) => await resolveFullCell(cell, fetchFullCell)
                  )
                )
            )
          )
      )
    );

  const copySelectedCells = () => {
    const blocks = collectCellSelectionBlocks({
      cellSelectionStore,
      dataColumnKeys: getDisplayedDataColumnKeys(columns),
      dataColumnStart,
      resultColumns,
      rows,
    });

    if (blocks.length === 0) {
      return false;
    }

    const pendingFetches = countCellsNeedingFullValueInBlocks(blocks);

    if (pendingFetches > MAX_SELECTION_FULL_VALUE_FETCHES) {
      toast.error(
        `Cell selection has ${pendingFetches} oversized values — narrow the selection before copying`
      );

      return true;
    }

    if (pendingFetches > 0) {
      writeClipboardDeferred(async () =>
        formatCellSelectionBlocks(await resolveCellSelectionBlocks(blocks))
      );

      return true;
    }

    writeClipboard(formatCellSelectionBlocks(blocks));

    return true;
  };

  const selectionForFullExport = () => {
    const selectedForExport = selected();

    if (selectedForExport.length === 0) {
      return null;
    }

    const pendingFetches = countCellsNeedingFullValue(selectedForExport);

    if (pendingFetches > MAX_SELECTION_FULL_VALUE_FETCHES) {
      toast.error(
        `Selection has ${pendingFetches} oversized values — use the toolbar export instead`
      );

      return null;
    }

    return async () =>
      pendingFetches > 0
        ? await resolveSelectedRows(selectedForExport)
        : selectedForExport;
  };

  const buildSelectionExport = (
    exportFormat: ExportFormat,
    exportRows: SelectedRow[]
  ) =>
    buildExport({
      exportFormat,
      rows: exportRows,
      columns: resultColumns,
      resourceName,
    });

  const buildSql = (cells: Map<string, TableCell | undefined>) =>
    buildSelectionExport("sql", [{ cells }]);

  return {
    clearSelection,
    copyCellValue: (row: GridRow, columnKey: string) => {
      copyCellValue({ columnKey, fetchFullCell, resultColumns, row });
    },
    copyRowAsSqlInsert: (row: GridRow) => {
      const cells = new Map<string, TableCell | undefined>();

      for (const column of resultColumns) {
        cells.set(column.columnName, getGridCell(row, column));
      }

      if ([...cells.values()].some((value) => cellNeedsFullValue(value))) {
        writeClipboardDeferred(async () => {
          const result = buildSql(await resolveRowCells(cells, fetchFullCell));

          if (!result.ok) {
            reportTruncatedExport(result);

            throw new Error("row contains unrecoverable truncated values");
          }

          return result.payload.contents;
        });

        return;
      }

      const result = buildSql(cells);

      if (!result.ok) {
        reportTruncatedExport(result);

        return;
      }

      writeClipboard(result.payload.contents);
    },
    copyRowValues: (row: GridRow) => {
      copyRowValues(row, resultColumns, fetchFullCell);
    },
    handleCellCopy: (
      { row, column }: CellCopyArgs<GridRow>,
      event?: ClipboardEvent<HTMLDivElement>
    ) => {
      if (hasActiveTextSelectionInsideGrid(event)) {
        return;
      }

      if (copySelectedCells()) {
        return;
      }

      copyCellValue({
        columnKey: column.key,
        fetchFullCell,
        resultColumns,
        row,
      });
    },
    handleCopySelection: (exportFormat: ExportFormat) => {
      const getRows = selectionForFullExport();

      if (getRows === null) {
        return;
      }

      writeClipboardDeferred(async () => {
        const result = buildSelectionExport(exportFormat, await getRows());

        if (!result.ok) {
          reportTruncatedExport(result);

          throw new Error("selection contains unrecoverable truncated values");
        }

        return result.payload.contents;
      });
    },
    handleExportSelection: (exportFormat: ExportFormat) => {
      const getRows = selectionForFullExport();

      if (getRows === null) {
        return;
      }

      const exportFullSelection = async () => {
        const exportRows = await getRows();

        const result = buildSelectionExport(exportFormat, exportRows);

        if (!result.ok) {
          reportTruncatedExport(result);

          return;
        }

        downloadBlob(
          result.payload.filename,
          result.payload.contents,
          result.payload.mimeType
        );
      };

      observeTask(exportFullSelection(), () => {
        toast.error("Couldn't fetch full values for the export");
      });
    },
  };
};

type SelectionActions = ReturnType<typeof useSelectionActions>;

export type { SelectionActions };

export { useSelectionActions };
