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

interface ChunkedExportPayload {
  contents: BlobPart[];
  filename: string;
  mimeType: string;
}

type ChunkedExportResult =
  | { ok: true; payload: ChunkedExportPayload }
  | { ok: false; reason: "truncated"; truncatedRowCount: number };

interface ChunkedExportBuilder {
  addRows: (rows: SelectedRow[]) => void;
  drainChunks: () => BlobPart[];
  finish: () => ChunkedExportResult;
}

const indentJsonChunk = (json: string) =>
  json
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");

const appendCsvRows = (
  chunks: string[],
  rows: SelectedRow[],
  keys: readonly string[]
) => {
  for (const row of rows) {
    chunks.push(formatCsvRow(row, keys), "\n");
  }

  return rows.length;
};

const appendJsonRows = ({
  chunks,
  rows,
  columns,
  keys,
  initialRowCount,
}: {
  chunks: string[];
  rows: SelectedRow[];
  columns: TableResultColumn[];
  keys: readonly string[];
  initialRowCount: number;
}) => {
  let appended = 0;

  for (const row of rows) {
    chunks.push(
      initialRowCount + appended === 0 ? "\n" : ",\n",
      indentJsonChunk(
        JSON.stringify(formatJsonRecord(row, columns, keys), null, 2)
      )
    );

    appended += 1;
  }

  return appended;
};

interface AppendSqlRowsArgs {
  chunks: string[];
  columns: TableResultColumn[];
  initialRowCount: number;
  keys: readonly string[];
  rows: SelectedRow[];
  schema: string;
  table: string;
}

const appendSqlRows = ({
  chunks,
  columns,
  keys,
  initialRowCount,
  rows,
  schema,
  table,
}: AppendSqlRowsArgs) => {
  if (columns.length === 0) {
    return 0;
  }

  let appended = 0;

  for (const row of rows) {
    if (initialRowCount + appended === 0) {
      const qualified = `${quoteSqlIdentifier(schema)}.${quoteSqlIdentifier(table)}`;

      const columnList = columns
        .map((column) => quoteSqlIdentifier(column.columnName))
        .join(", ");

      chunks.push(`INSERT INTO ${qualified} (${columnList}) VALUES\n`);
    } else {
      chunks.push(",\n");
    }

    chunks.push(formatSqlValueRow(row, keys));

    appended += 1;
  }

  return appended;
};

const hasNoSqlRows = (rowCount: number, columnCount: number) =>
  rowCount === 0 || columnCount === 0;

const createChunkedExportBuilder = (
  exportFormat: ExportFormat,
  columns: TableResultColumn[],
  resourceName: string
) => {
  const { schema, table } = parseTableQualifiedName(resourceName);
  const keys = resultColumnKeys(columns);

  const normalizedFormat =
    exportFormat === "json" || exportFormat === "sql" ? exportFormat : "csv";

  const chunks: string[] = [];
  let rowCount = 0;
  let truncatedRowCount = 0;

  if (normalizedFormat === "csv") {
    chunks.push(
      columns.map((column) => escapeCsv(column.columnName)).join(","),
      "\n"
    );
  }

  if (normalizedFormat === "json") {
    chunks.push("[");
  }

  const addRows = (rows: SelectedRow[]) => {
    const nextTruncatedRowCount = countRowsWithTruncatedCells(rows, keys);

    if (nextTruncatedRowCount > 0) {
      truncatedRowCount += nextTruncatedRowCount;

      return;
    }

    if (normalizedFormat === "csv") {
      rowCount += appendCsvRows(chunks, rows, keys);

      return;
    }

    if (normalizedFormat === "json") {
      rowCount += appendJsonRows({
        chunks,
        rows,
        columns,
        keys,
        initialRowCount: rowCount,
      });

      return;
    }

    rowCount += appendSqlRows({
      chunks,
      columns,
      keys,
      initialRowCount: rowCount,
      rows,
      schema,
      table,
    });
  };

  const drainChunks = () => {
    const drained = [...chunks];

    chunks.length = 0;

    return drained;
  };

  const finish = () => {
    if (truncatedRowCount > 0) {
      return {
        ok: false,
        reason: "truncated",
        truncatedRowCount,
      } satisfies ChunkedExportResult;
    }

    switch (normalizedFormat) {
      case "csv": {
        return {
          ok: true,
          payload: {
            contents: [...chunks],
            filename: buildFilename(table, "csv"),
            mimeType: "text/csv;charset=utf-8",
          },
        } satisfies ChunkedExportResult;
      }
      case "json": {
        chunks.push(rowCount === 0 ? "]\n" : "\n]\n");

        return {
          ok: true,
          payload: {
            contents: [...chunks],
            filename: buildFilename(table, "json"),
            mimeType: "application/json",
          },
        } satisfies ChunkedExportResult;
      }
      case "sql": {
        if (hasNoSqlRows(rowCount, columns.length)) {
          return {
            ok: true,
            payload: {
              contents: [`-- No rows selected for "${schema}"."${table}"\n`],
              filename: buildFilename(table, "sql"),
              mimeType: "application/sql",
            },
          } satisfies ChunkedExportResult;
        }

        chunks.push(";\n");

        return {
          ok: true,
          payload: {
            contents: [...chunks],
            filename: buildFilename(table, "sql"),
            mimeType: "application/sql",
          },
        } satisfies ChunkedExportResult;
      }
      default: {
        return {
          ok: true,
          payload: {
            contents: [...chunks],
            filename: buildFilename(table, "csv"),
            mimeType: "text/csv;charset=utf-8",
          },
        } satisfies ChunkedExportResult;
      }
    }
  };

  return { addRows, drainChunks, finish } satisfies ChunkedExportBuilder;
};

export type { ChunkedExportPayload, ChunkedExportResult };

export { createChunkedExportBuilder };
