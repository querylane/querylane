import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { rawCellText, rawCellValue } from "./cell-value";
import type { SelectedRow } from "./columns";

const SQL_NUMERIC_PATTERN = /^-?\d+(?:\.\d+)?$/u;

const CSV_FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/u;

const CSV_QUOTE_REQUIRED_PATTERN = /[",\n\r]/u;

const CSV_QUOTE_PATTERN = /"/gu;

const SQL_QUOTE_PATTERN = /'/gu;

const SQL_IDENTIFIER_QUOTE_PATTERN = /"/gu;

const escapeCsv = (value: string, neutralizeFormula = true) => {
  const safeValue =
    neutralizeFormula && CSV_FORMULA_PREFIX_PATTERN.test(value)
      ? `'${value}`
      : value;

  if (safeValue === "" || CSV_QUOTE_REQUIRED_PATTERN.test(safeValue)) {
    return `"${safeValue.replaceAll(CSV_QUOTE_PATTERN, '""')}"`;
  }

  return safeValue;
};

const formatCsvRow = (row: SelectedRow, keys: readonly string[]) => {
  const cells = keys.map((key) => {
    const raw = rawCellValue(row.cells.get(key));

    return raw.kind === "null"
      ? ""
      : escapeCsv(rawCellText(raw), raw.kind === "text");
  });

  return cells.join(",");
};

const formatJsonRecord = (
  row: SelectedRow,
  columns: TableResultColumn[],
  keys: readonly string[]
) => {
  const record: Record<string, string | boolean | null> = {};

  for (const [index, column] of columns.entries()) {
    const raw = rawCellValue(row.cells.get(keys[index] ?? column.columnName));

    if (raw.kind === "null") {
      record[column.columnName] = null;
    } else if (raw.kind === "bool") {
      record[column.columnName] = raw.value;
    } else {
      record[column.columnName] = raw.text;
    }
  }

  return record;
};

const quoteSqlIdentifier = (identifier: string) =>
  `"${identifier.replaceAll(SQL_IDENTIFIER_QUOTE_PATTERN, '""')}"`;

const formatSqlLiteral = (cell: TableCell | undefined) => {
  const raw = rawCellValue(cell);

  if (raw.kind === "null") {
    return "NULL";
  }

  if (raw.kind === "bool") {
    return raw.value ? "TRUE" : "FALSE";
  }

  if (raw.kind === "number" && SQL_NUMERIC_PATTERN.test(raw.text)) {
    return raw.text;
  }

  return `'${raw.text.replaceAll(SQL_QUOTE_PATTERN, "''")}'`;
};

const formatSqlValueRow = (row: SelectedRow, keys: readonly string[]) => {
  const literals = keys
    .map((key) => formatSqlLiteral(row.cells.get(key)))
    .join(", ");

  return `  (${literals})`;
};

export {
  escapeCsv,
  formatCsvRow,
  formatJsonRecord,
  formatSqlValueRow,
  quoteSqlIdentifier,
};
