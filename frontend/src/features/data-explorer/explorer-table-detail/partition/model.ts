import { formatBytes } from "@/lib/resources/format";
import { parseTableQualifiedName } from "@/lib/resources/parse";
import type {
  TablePartition,
  TablePartitionMetadata,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { PartitionBoundKind } from "./bounds";
import {
  isDateInsideRange,
  partitionBoundKind,
  partitionBoundLabel,
} from "./bounds";
import {
  formatPartitionResourceLabel,
  partitionSchemaName,
} from "./resource-label";
import { formatPartitionRows, formatPartitionTotalRows } from "./row-counts";

interface PartitionDisplayRow {
  boundKind: PartitionBoundKind;
  boundLabel: string;
  estimatedRows: number;
  isCurrent: boolean;
  isDefault: boolean;
  name: string;
  partitionBound: string;
  resourceLabel: string;
  rowsLabel: string;
  schemaName: string;
  shareLabel: string;
  shareWidthClassName: string;
  sizeBytes: number;
  sizeLabel: string;
  table: string;
}

interface PartitionViewModel {
  defaultPartition: PartitionDisplayRow | undefined;
  rows: PartitionDisplayRow[];
  totalRowsLabel: string;
  totalSizeLabel: string;
}

const PARTITION_SHARE_WIDTH_CLASSES = [
  "w-0",
  "w-1/12",
  "w-2/12",
  "w-3/12",
  "w-4/12",
  "w-5/12",
  "w-6/12",
  "w-7/12",
  "w-8/12",
  "w-9/12",
  "w-10/12",
  "w-11/12",
  "w-full",
] as const;

const PERCENT_FACTOR = 100;

function hasPartitionMetadata(
  metadata: TablePartitionMetadata | undefined
): metadata is TablePartitionMetadata {
  return Boolean(
    metadata &&
      (metadata.partitionKey ||
        metadata.partitionBound ||
        metadata.parentTable ||
        metadata.childPartitions.length > 0)
  );
}

function derivePartitionTabCount(metadata: TablePartitionMetadata | undefined) {
  if (!metadata || metadata.partitionCount <= 0) {
    return undefined;
  }

  return metadata.partitionCount;
}

function filterPartitionDisplayRows(
  rows: PartitionDisplayRow[],
  search: string
) {
  const query = search.trim().toLocaleLowerCase();

  if (!query) {
    return rows;
  }

  return rows.filter((row) =>
    [
      row.name,
      row.resourceLabel,
      row.schemaName,
      row.partitionBound,
      row.boundLabel,
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query)
  );
}

function bigintToNumber(value: bigint) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric) || numeric < 0) {
    return 0;
  }

  return numeric;
}

function widthClassForRatio<T extends string>(
  ratio: number,
  classes: readonly [T, ...T[]]
) {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return classes[0];
  }

  const maxIndex = classes.length - 1;
  const bounded = Math.min(Math.max(ratio, 0), 1);

  return classes[Math.max(1, Math.round(bounded * maxIndex))] ?? classes[0];
}

function partitionDisplayName(partition: TablePartition) {
  if (partition.displayName) {
    return partition.displayName;
  }

  if (!partition.table) {
    return "—";
  }

  try {
    return parseTableQualifiedName(partition.table).table;
  } catch {
    return partition.table;
  }
}

function buildPartitionDisplayRow({
  currentPartition,
  partition,
  rowCount,
  size,
  totalRows,
}: {
  currentPartition: string | undefined;
  partition: TablePartition;
  rowCount: number;
  size: number;
  totalRows: number;
}) {
  const boundKind = partitionBoundKind(partition);
  const share = totalRows > 0 ? rowCount / totalRows : 0;
  const isDefault = boundKind === "default";

  return {
    boundKind,
    boundLabel: partitionBoundLabel(partition.partitionBound, boundKind),
    estimatedRows: rowCount,
    isCurrent: !isDefault && currentPartition === partition.table,
    isDefault,
    name: partitionDisplayName(partition),
    partitionBound: partition.partitionBound,
    resourceLabel: formatPartitionResourceLabel(partition.table),
    rowsLabel: rowCount > 0 ? formatPartitionRows(rowCount) : "—",
    schemaName: partitionSchemaName(partition),
    shareLabel: totalRows > 0 ? `${Math.round(share * PERCENT_FACTOR)}%` : "—",
    shareWidthClassName: widthClassForRatio(
      share,
      PARTITION_SHARE_WIDTH_CLASSES
    ),
    sizeBytes: size,
    sizeLabel: size > 0 ? formatBytes(size) : "—",
    table: partition.table,
  } satisfies PartitionDisplayRow;
}

function derivePartitionViewModel({
  currentDate = new Date(),
  partitions,
}: {
  currentDate?: Date | undefined;
  partitions: TablePartition[];
}) {
  const rowsWithNumbers = partitions.map((partition) => ({
    partition,
    rows: bigintToNumber(partition.estimatedRows),
    size: bigintToNumber(partition.sizeBytes),
  }));

  const totalRows = rowsWithNumbers.reduce((sum, row) => sum + row.rows, 0);
  const totalSize = rowsWithNumbers.reduce((sum, row) => sum + row.size, 0);

  const currentPartition = rowsWithNumbers.find(({ partition }) =>
    isDateInsideRange(partition.partitionBound, currentDate)
  )?.partition.table;

  const rows = rowsWithNumbers.map(({ partition, rows: rowCount, size }) =>
    buildPartitionDisplayRow({
      currentPartition,
      partition,
      rowCount,
      size,
      totalRows,
    })
  );

  return {
    defaultPartition: rows.find((row) => row.isDefault),
    rows,
    totalRowsLabel: totalRows > 0 ? formatPartitionTotalRows(totalRows) : "—",
    totalSizeLabel: totalSize > 0 ? formatBytes(totalSize) : "—",
  } satisfies PartitionViewModel;
}

export type { PartitionDisplayRow, PartitionViewModel };

export {
  derivePartitionTabCount,
  derivePartitionViewModel,
  filterPartitionDisplayRows,
  hasPartitionMetadata,
};
