import { create } from "@bufbuild/protobuf";
import type { ReactNode } from "react";
import { getGridCell } from "@/components/data-grid/table-data-grid/cell/access";
import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import { formatTableCell } from "@/features/data-explorer/table-data/table-value-format";
import { tryParseTableQualifiedName } from "@/lib/resources/parse";
import type {
  RowFilter,
  TableCell,
  TableResultColumn,
  TableValue,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  RowFilterGroup_Logic,
  RowFilterGroupSchema,
  RowFilterSchema,
  RowPredicate_Operator,
  RowPredicateSchema,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

interface TableForeignKeyReference {
  sourceColumns: string[];
  targetColumns: string[];
  targetTableName: string;
}

type RenderOpenReferencedTableLink = (
  tableName: string,
  onNavigate: () => void
) => ReactNode;

interface ForeignKeyReferencePreview {
  displayValue: string;
  isComposite: boolean;
  reference: TableForeignKeyReference;
  requiredFilter: RowFilter;
  sourceColumn: string;
  targetLabel: string;
}

const ignoreUnknownTableValueKind = (value: never) => {
  Boolean(value);
};

const tableCellValueToFilterValue = (cell: TableCell | undefined) => {
  const sourceValue = cell?.truncated === true ? undefined : cell?.value;
  const value = sourceValue?.kind;

  let filterValue: TableValue | undefined;

  switch (value?.case) {
    case undefined:
    case "nullValue": {
      break;
    }
    case "bytesValue":
    case "doubleValue": {
      if (value.case !== "doubleValue" || Number.isFinite(value.value)) {
        filterValue = sourceValue;
      }

      break;
    }
    case "boolValue":
    case "int64Value":
    case "jsonValue":
    case "numericValue":
    case "stringValue":
    case "timestampValue": {
      filterValue = sourceValue;

      break;
    }
    default: {
      ignoreUnknownTableValueKind(value);
    }
  }

  return filterValue;
};

const foreignKeyReferencesForColumn = (
  references: readonly TableForeignKeyReference[],
  columnName: string
) =>
  references.filter((reference) =>
    reference.sourceColumns.includes(columnName)
  );

const buildForeignKeyRequiredFilter = ({
  reference,
  resultColumns,
  row,
}: {
  reference: TableForeignKeyReference;
  resultColumns: readonly TableResultColumn[];
  row: GridRow;
}) => {
  const children: RowFilter[] = [];

  const resultColumnsByName = Map.groupBy(
    resultColumns,
    (column) => column.columnName
  );

  for (const [index, sourceColumn] of reference.sourceColumns.entries()) {
    const targetColumn = reference.targetColumns[index];
    const resultColumn = resultColumnsByName.get(sourceColumn)?.[0];

    if (
      !(
        resultColumn &&
        typeof targetColumn === "string" &&
        targetColumn.length > 0
      )
    ) {
      continue;
    }

    const filterValue = tableCellValueToFilterValue(
      getGridCell(row, resultColumn)
    );

    if (!filterValue) {
      continue;
    }

    children.push(
      create(RowFilterSchema, {
        node: {
          case: "predicate",
          value: create(RowPredicateSchema, {
            column: targetColumn,
            operator: RowPredicate_Operator.EQUAL,
            values: [filterValue],
          }),
        },
      })
    );
  }

  return children.length !== reference.sourceColumns.length ||
    children.length === 0
    ? undefined
    : create(RowFilterSchema, {
        node: {
          case: "group",
          value: create(RowFilterGroupSchema, {
            children,
            logic: RowFilterGroup_Logic.AND,
          }),
        },
      });
};

const buildForeignKeyReferencePreview = ({
  reference,
  resultColumns,
  row,
  sourceColumn,
}: {
  reference: TableForeignKeyReference;
  resultColumns: readonly TableResultColumn[];
  row: GridRow;
  sourceColumn: string;
}) => {
  const resultColumn = resultColumns.find(
    (column) => column.columnName === sourceColumn
  );

  const target = resultColumn
    ? tryParseTableQualifiedName(reference.targetTableName)
    : undefined;

  const formatted =
    target && resultColumn
      ? formatTableCell(getGridCell(row, resultColumn), resultColumn)
      : undefined;

  const requiredFilter =
    formatted &&
    !formatted.isNull &&
    !formatted.isTruncated &&
    formatted.display.trim() !== ""
      ? buildForeignKeyRequiredFilter({ reference, resultColumns, row })
      : undefined;

  return requiredFilter && formatted && target
    ? ({
        displayValue: formatted.display,
        isComposite: reference.sourceColumns.length > 1,
        reference,
        requiredFilter,
        sourceColumn,
        targetLabel: `${target.schema}.${target.table}`,
      } satisfies ForeignKeyReferencePreview | undefined)
    : undefined;
};

export type {
  ForeignKeyReferencePreview,
  RenderOpenReferencedTableLink,
  TableForeignKeyReference,
};

export { buildForeignKeyReferencePreview, foreignKeyReferencesForColumn };
