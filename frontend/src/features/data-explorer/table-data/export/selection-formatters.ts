import { parseTableQualifiedName } from "@/lib/resources/parse";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import type { SelectedRow } from "./columns";
import { countRowsWithTruncatedCells, resultColumnKeys } from "./columns";
import type { ExportFormat } from "./file-details";
import { buildFilename } from "./file-details";
import {
  escapeCsv,
  formatCsvRow,
  formatJsonRecord,
  formatSqlValueRow,
  quoteSqlIdentifier,
} from "./row-formats";

interface ExportPayload {
  contents: string;
  filename: string;
  mimeType: string;
}

type ExportResult =
  | { ok: true; payload: ExportPayload }
  | { ok: false; reason: "truncated"; truncatedRowCount: number };

const formatRowsAsCsv = (
  rows: SelectedRow[],
  columns: TableResultColumn[],
  resourceName: string
) => {
  const { table } = parseTableQualifiedName(resourceName);

  const header = columns
    .map((column) => escapeCsv(column.columnName))
    .join(",");

  const keys = resultColumnKeys(columns);
  const lines = [header];

  for (const row of rows) {
    lines.push(formatCsvRow(row, keys));
  }

  return {
    contents: `${lines.join("\n")}\n`,
    filename: buildFilename(table, "csv"),
    mimeType: "text/csv;charset=utf-8",
  } satisfies ExportPayload;
};

const formatRowsAsJson = (
  rows: SelectedRow[],
  columns: TableResultColumn[],
  resourceName: string
) => {
  const { table } = parseTableQualifiedName(resourceName);
  const keys = resultColumnKeys(columns);
  const records = rows.map((row) => formatJsonRecord(row, columns, keys));

  return {
    contents: `${JSON.stringify(records, null, 2)}\n`,
    filename: buildFilename(table, "json"),
    mimeType: "application/json",
  } satisfies ExportPayload;
};

const formatRowsAsSql = (
  rows: SelectedRow[],
  columns: TableResultColumn[],
  resourceName: string
) => {
  const { schema, table } = parseTableQualifiedName(resourceName);
  const qualified = `${quoteSqlIdentifier(schema)}.${quoteSqlIdentifier(table)}`;

  const columnList = columns
    .map((column) => quoteSqlIdentifier(column.columnName))
    .join(", ");

  if (rows.length === 0 || columns.length === 0) {
    return {
      contents: `-- No rows selected for ${qualified}\n`,
      filename: buildFilename(table, "sql"),
      mimeType: "application/sql",
    } satisfies ExportPayload;
  }

  const keys = resultColumnKeys(columns);
  const valueLines = rows.map((row) => formatSqlValueRow(row, keys));

  const contents = `INSERT INTO ${qualified} (${columnList}) VALUES\n${valueLines.join(
    ",\n"
  )};\n`;

  return {
    contents,
    filename: buildFilename(table, "sql"),
    mimeType: "application/sql",
  } satisfies ExportPayload;
};

const buildExport = ({
  exportFormat,
  rows,
  columns,
  resourceName,
}: {
  exportFormat: ExportFormat;
  rows: SelectedRow[];
  columns: TableResultColumn[];
  resourceName: string;
}) => {
  const truncatedRowCount = countRowsWithTruncatedCells(
    rows,
    resultColumnKeys(columns)
  );

  if (truncatedRowCount > 0) {
    return {
      ok: false,
      reason: "truncated",
      truncatedRowCount,
    } satisfies ExportResult;
  }

  let payload: ExportPayload;

  switch (exportFormat) {
    case "csv": {
      payload = formatRowsAsCsv(rows, columns, resourceName);

      break;
    }
    case "json": {
      payload = formatRowsAsJson(rows, columns, resourceName);

      break;
    }
    case "sql": {
      payload = formatRowsAsSql(rows, columns, resourceName);

      break;
    }
    default: {
      payload = formatRowsAsCsv(rows, columns, resourceName);
    }
  }

  return { ok: true, payload } satisfies ExportResult;
};

export type { ExportPayload, ExportResult };

export { buildExport };
