import { format } from "date-fns";
import { parseTableQualifiedName } from "@/lib/resources/parse";

type ExportFormat = "csv" | "sql" | "json";

interface ExportFileDetails {
  extensions: string[];
  filename: string;
  mimeType: string;
}

const FILENAME_DATE_FORMAT = "yyyy-MM-dd";

const SAFE_FILENAME_PATTERN = /[^a-zA-Z0-9_.-]+/gu;

const buildFilename = (table: string, ext: string) => {
  const date = format(new Date(), FILENAME_DATE_FORMAT);
  const safeTable = table.replaceAll(SAFE_FILENAME_PATTERN, "_") || "table";

  return `${safeTable}_${date}.${ext}`;
};

const csvFileDetails = (table: string) =>
  ({
    extensions: [".csv"],
    filename: buildFilename(table, "csv"),
    mimeType: "text/csv;charset=utf-8",
  }) satisfies ExportFileDetails;

const getExportFileDetails = (
  exportFormat: ExportFormat,
  resourceName: string
) => {
  const { table } = parseTableQualifiedName(resourceName);

  switch (exportFormat) {
    case "json": {
      return {
        extensions: [".json"],
        filename: buildFilename(table, "json"),
        mimeType: "application/json",
      } satisfies ExportFileDetails;
    }
    case "sql": {
      return {
        extensions: [".sql"],
        filename: buildFilename(table, "sql"),
        mimeType: "application/sql",
      } satisfies ExportFileDetails;
    }

    case "csv": {
      return csvFileDetails(table);
    }
    default: {
      return csvFileDetails(table);
    }
  }
};

export type { ExportFileDetails, ExportFormat };

export { buildFilename, getExportFileDetails };
