"use client";

import { getGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import { RecordDetailDrawer } from "@/components/data-grid/table-data-grid/record/detail-drawer";
import { tryParseRelationQualifiedName } from "@/lib/resources/parse";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

function buildOpenRowCells(
  openRow: GridRow | undefined,
  resultColumns: TableResultColumn[]
) {
  const openRowCells = new Map<string, TableCell | undefined>();

  if (!openRow) {
    return openRowCells;
  }

  for (const column of resultColumns) {
    openRowCells.set(column.columnName, getGridCell(openRow, column));
  }

  return openRowCells;
}

function RecordDetailDrawerHost({
  name,
  openRowIndex,
  pkColumnSet,
  resultColumns,
  rows,
  setOpenRowIndex,
  title,
}: {
  name: string;
  openRowIndex: number | null;
  pkColumnSet: Set<string>;
  resultColumns: TableResultColumn[];
  rows: GridRow[];
  setOpenRowIndex: (next: number | null) => void;
  title?: string | undefined;
}) {
  const relationQualifiedName = tryParseRelationQualifiedName(name) ?? {
    relation: "",
    schema: "",
  };

  const openRow =
    openRowIndex !== null && openRowIndex >= 0 && openRowIndex < rows.length
      ? rows[openRowIndex]
      : undefined;

  const openRowCells = buildOpenRowCells(openRow, resultColumns);

  return (
    <RecordDetailDrawer
      columns={resultColumns}
      hasNext={openRowIndex !== null && openRowIndex < rows.length - 1}
      hasPrev={openRowIndex !== null && openRowIndex > 0}
      name={name}
      onNext={() => {
        if (openRowIndex !== null && openRowIndex < rows.length - 1) {
          setOpenRowIndex(openRowIndex + 1);
        }
      }}
      onOpenChange={(next) => {
        if (!next) {
          setOpenRowIndex(null);
        }
      }}
      onPrev={() => {
        if (openRowIndex !== null && openRowIndex > 0) {
          setOpenRowIndex(openRowIndex - 1);
        }
      }}
      onRowIndexChange={(nextRowIndex) => {
        setOpenRowIndex(nextRowIndex);
      }}
      open={openRow !== undefined}
      pkColumnSet={pkColumnSet}
      rowCells={openRowCells}
      rowCount={rows.length}
      rowIndex={openRowIndex ?? 0}
      tableName={{
        schema: relationQualifiedName.schema,
        table: relationQualifiedName.relation,
      }}
      title={title}
    />
  );
}

export { RecordDetailDrawerHost };
