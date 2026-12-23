import { formatBytes } from "@/lib/resources/format";
import type { PartitionDisplayRow } from "./model";

interface PartitionRowsSummary {
  totalRowsLabel: string;
  totalSizeLabel: string;
}

const TRAILING_ZERO_DECIMAL = /\.0+$/u;

const TRAILING_DECIMAL_ZEROES = /(?<capture1>\.\d*?)0+$/u;

const THOUSAND = 1000;

const MILLION = 1_000_000;

const BILLION = 1_000_000_000;

const summarizePartitionDisplayRows = (rows: PartitionDisplayRow[]) => {
  const totalRows = rows.reduce((sum, row) => sum + row.estimatedRows, 0);
  const totalSize = rows.reduce((sum, row) => sum + row.sizeBytes, 0);

  return {
    totalRowsLabel: totalRows > 0 ? formatPartitionTotalRows(totalRows) : "—",
    totalSizeLabel: totalSize > 0 ? formatBytes(totalSize) : "—",
  } satisfies PartitionRowsSummary;
};

const formatPartitionRows = (value: number) => {
  if (value < THOUSAND) {
    return String(Math.round(value));
  }

  if (value < MILLION) {
    const scaled = value / THOUSAND;

    return `${scaled
      .toFixed(scaled < 10 ? 1 : 0)
      .replace(TRAILING_ZERO_DECIMAL, "")}k`;
  }

  if (value < BILLION) {
    return `${(value / MILLION)
      .toFixed(2)
      .replace(TRAILING_ZERO_DECIMAL, "")
      .replace(TRAILING_DECIMAL_ZEROES, "$1")}M`;
  }

  return `${(value / BILLION).toFixed(1).replace(TRAILING_ZERO_DECIMAL, "")}B`;
};

const formatPartitionTotalRows = (value: number) => {
  if (value < MILLION) {
    return formatPartitionRows(value);
  }

  if (value < BILLION) {
    return `${(value / MILLION)
      .toFixed(1)
      .replace(TRAILING_ZERO_DECIMAL, "")}M`;
  }

  return `${(value / BILLION).toFixed(1)}B`;
};

export type { PartitionRowsSummary };

export {
  formatPartitionRows,
  formatPartitionTotalRows,
  summarizePartitionDisplayRows,
};
