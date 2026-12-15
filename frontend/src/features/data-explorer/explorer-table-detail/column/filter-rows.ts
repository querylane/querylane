import type { ColumnRow } from "@/features/data-explorer/explorer-table-detail/column/rows";
import { describePostgresType } from "@/features/data-explorer/postgres/postgres-type-display";
import type {
  ColumnDetailFilters,
  ColumnGenerationFilter,
  ColumnKeyFilter,
} from "./filter-types";

const columnDefaultKind = (row: ColumnRow) =>
  row.column.defaultValue ? "has-default" : "no-default";

const columnGenerationKinds = (row: ColumnRow) => {
  const kinds: ColumnGenerationFilter[] = [];

  if (row.column.isIdentity) {
    kinds.push("identity");
  }

  if (row.column.isGenerated) {
    kinds.push("generated");
  }

  return kinds.length > 0 ? kinds : ["regular"];
};

const columnTypeCategory = (row: ColumnRow) =>
  describePostgresType(row.column).category;

const columnKeyKinds = (row: ColumnRow) => {
  const kinds: ColumnKeyFilter[] = [];

  if (row.column.isPrimaryKey) {
    kinds.push("primary");
  }

  if (row.fks.length > 0) {
    kinds.push("foreign");
  }

  if (row.column.isUnique) {
    kinds.push("unique");
  }

  if (
    row.isIndexed &&
    !(row.column.isPrimaryKey || row.column.isUnique || row.fks.length > 0)
  ) {
    kinds.push("index");
  }

  return kinds.length > 0 ? kinds : ["none"];
};

const columnNullability = (row: ColumnRow) =>
  row.column.isNullable ? "nullable" : "not-null";

const matchesSelected = <Value>(
  selected: ReadonlySet<Value>,
  rowValues: Value[]
) =>
  selected.size === 0 || rowValues.some((rowValue) => selected.has(rowValue));

const filterColumnDetailRows = (
  rows: ColumnRow[],
  filters: ColumnDetailFilters
) => {
  const types = new Set(filters.typeCategories);
  const keys = new Set(filters.keyKinds);
  const nullability = new Set(filters.nullability);
  const defaults = new Set(filters.defaultKinds);
  const generations = new Set(filters.generationKinds);

  return rows.filter(
    (row) =>
      matchesSelected(types, [columnTypeCategory(row)]) &&
      matchesSelected(keys, columnKeyKinds(row)) &&
      matchesSelected(nullability, [columnNullability(row)]) &&
      matchesSelected(defaults, [columnDefaultKind(row)]) &&
      matchesSelected(generations, columnGenerationKinds(row))
  );
};

export {
  columnDefaultKind,
  columnGenerationKinds,
  columnKeyKinds,
  columnNullability,
  columnTypeCategory,
  filterColumnDetailRows,
};
