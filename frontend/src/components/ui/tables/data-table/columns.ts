import type { RowData } from "@tanstack/react-table";
import type { ListColumnOption } from "@/lib/lists/column-options";
import type { DataTableColumnDef } from "./model";

const WORD_BOUNDARY_PATTERN = /(?<lower>[a-z])(?<upper>[A-Z])/gu;

const FIRST_LETTER_PATTERN = /^./u;

const columnId = <Row extends RowData>(column: DataTableColumnDef<Row>) => {
  if (column.id !== undefined) {
    return column.id;
  }

  if ("accessorKey" in column) {
    return String(column.accessorKey).replaceAll(".", "_");
  }

  return typeof column.header === "string" ? column.header : undefined;
};

const columnLabel = <Row extends RowData>(
  column: DataTableColumnDef<Row>,
  id: string
) => {
  if (column.meta?.label !== undefined && column.meta.label !== "") {
    return column.meta.label;
  }

  if (typeof column.header === "string") {
    return column.header;
  }

  return id
    .replaceAll(WORD_BOUNDARY_PATTERN, "$<lower> $<upper>")
    .replaceAll("_", " ")
    .replace(FIRST_LETTER_PATTERN, (letter) => letter.toUpperCase());
};

const listColumnDefinitions = <Row extends RowData>(
  columns: readonly DataTableColumnDef<Row>[]
) => {
  const definitions: ListColumnOption[] = [];

  for (const column of columns) {
    if ("columns" in column) {
      definitions.push(...listColumnDefinitions(column.columns));

      continue;
    }

    const id = columnId(column);

    if (id === undefined) {
      continue;
    }

    definitions.push({
      id,
      required: column.enableHiding === false,
      sortable:
        column.enableSorting !== false &&
        ("accessorKey" in column || "accessorFn" in column),
      label: columnLabel(column, id),
    });
  }

  return definitions;
};

export { listColumnDefinitions };
