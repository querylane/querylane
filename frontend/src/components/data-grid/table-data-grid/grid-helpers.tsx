import type { Column } from "react-data-grid";
import { getGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import { DataCell } from "@/components/data-grid/table-data-grid/cell/data-cell";
import { ForeignKeyDataCell } from "@/components/data-grid/table-data-grid/cell/reference";
import type {
  ForeignKeyReferencePreview,
  RenderOpenReferencedTableLink,
  TableForeignKeyReference,
} from "@/components/data-grid/table-data-grid/cell/reference-state";
import {
  buildForeignKeyReferencePreview,
  foreignKeyReferencesForColumn,
} from "@/components/data-grid/table-data-grid/cell/reference-state";
import { ColumnHeader } from "@/components/data-grid/table-data-grid/columns/header";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { RowCount_Status } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

interface BuildColumnArgs {
  canHide: boolean;
  column: TableResultColumn;
  /** Header sort/hide/freeze menu and drag-to-reorder; defaults to true. */
  columnMenu?: boolean | undefined;
  foreignKeyReferences?: readonly TableForeignKeyReference[] | undefined;
  isFrozen: boolean;
  onCopyName: () => void;
  onHide?: (() => void) | undefined;
  onSortAsc: () => void;
  onSortDesc: () => void;
  onToggleFreeze: () => void;
  pkColumnSet: Set<string>;
  renderOpenReferencedTableLink?: RenderOpenReferencedTableLink | undefined;
  resultColumns?: readonly TableResultColumn[] | undefined;
  sortDirection?: "ASC" | "DESC" | undefined;
  sortPriority?: number | undefined;
}

const MIN_COLUMN_WIDTH = 140;
const MAX_COLUMN_WIDTH = 500;

const buildColumn = ({
  canHide,
  columnMenu = true,
  column,
  foreignKeyReferences = [],
  isFrozen,
  onCopyName,
  onHide,
  onSortAsc,
  onSortDesc,
  onToggleFreeze,
  pkColumnSet,
  resultColumns = [column],
  renderOpenReferencedTableLink,
  sortDirection,
  sortPriority,
}: BuildColumnArgs) => {
  const columnKey = column.columnName;
  const isPrimaryKey = pkColumnSet.has(columnKey);

  const columnForeignKeyReferences = foreignKeyReferencesForColumn(
    foreignKeyReferences,
    columnKey
  );

  const previewByRow = new WeakMap<
    GridRow,
    ForeignKeyReferencePreview | null
  >();

  const getForeignKeyPreview = (row: GridRow) => {
    const cachedPreview = previewByRow.get(row);

    if (cachedPreview !== undefined) {
      return cachedPreview;
    }

    let preview: ForeignKeyReferencePreview | null = null;

    for (const reference of columnForeignKeyReferences) {
      preview =
        buildForeignKeyReferencePreview({
          reference,
          resultColumns,
          row,
          sourceColumn: columnKey,
        }) ?? null;

      if (preview) {
        break;
      }
    }

    previewByRow.set(row, preview);

    return preview;
  };

  return {
    cellClass: "",
    draggable: columnMenu,
    frozen: isFrozen,
    key: columnKey,
    maxWidth: MAX_COLUMN_WIDTH,
    minWidth: MIN_COLUMN_WIDTH,
    name: columnKey,
    renderCell: ({ row }) => {
      const cell = getGridCell(row, column);

      if (cell === undefined) {
        return null;
      }

      const foreignKeyPreview = getForeignKeyPreview(row);

      if (foreignKeyPreview) {
        return (
          <ForeignKeyDataCell
            cell={cell}
            column={column}
            preview={foreignKeyPreview}
            renderOpenReferencedTableLink={renderOpenReferencedTableLink}
          />
        );
      }

      return <DataCell cell={cell} column={column} />;
    },
    renderHeaderCell: () => (
      <ColumnHeader
        canHide={canHide}
        column={column}
        isFrozen={isFrozen}
        isPrimaryKey={isPrimaryKey}
        onCopyName={onCopyName}
        onHide={onHide}
        onSortAsc={onSortAsc}
        onSortDesc={onSortDesc}
        onToggleFreeze={onToggleFreeze}
        showMenu={columnMenu}
        sortDirection={sortDirection}
        sortPriority={sortPriority}
      />
    ),
    resizable: true,
    sortable: false,
    width: "auto",
  } satisfies Column<GridRow>;
};

interface PageLabelArgs {
  pageIndex: number;
  pageSize: number;
  rowCount: { status: RowCount_Status; value: bigint } | undefined;
}

const buildPageLabel = ({ pageIndex, pageSize, rowCount }: PageLabelArgs) => {
  const currentPage = pageIndex + 1;

  if (!rowCount) {
    return `Page ${currentPage}`;
  }

  if (
    rowCount.status === RowCount_Status.AVAILABLE ||
    rowCount.status === RowCount_Status.ESTIMATED
  ) {
    if (rowCount.value <= 0n) {
      return `Page ${currentPage}`;
    }

    const safePageSize = BigInt(Math.max(1, pageSize));
    const totalPages = (rowCount.value + safePageSize - 1n) / safePageSize;
    const prefix = rowCount.status === RowCount_Status.ESTIMATED ? "≈" : "";

    return `Page ${currentPage} of ${prefix}${totalPages.toLocaleString()}`;
  }

  return `Page ${currentPage}`;
};

export { buildColumn, buildPageLabel };
