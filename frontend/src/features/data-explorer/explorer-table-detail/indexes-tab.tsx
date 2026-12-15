import type { LucideIcon } from "lucide-react";
import {
  Binary,
  Boxes,
  GitBranch,
  Hash,
  ListTree,
  Network,
  RadioTower,
  Rows3,
  Search,
  Sparkles,
  Table2,
} from "lucide-react";
import { useState } from "react";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Badge } from "@/components/ui/querylane/content/badge";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { filterIndexesByMethod } from "@/features/data-explorer/explorer-table-detail/inventory-filters";
import { presentIndexMethodOptions } from "@/features/data-explorer/explorer-table-detail/inventory-options";
import { deriveMetadataToolbar } from "@/features/data-explorer/explorer-table-detail/metadata";
import {
  FacetFilterBar,
  MetadataTabResult,
  Pill,
  TabError,
  TabSkeleton,
} from "@/features/data-explorer/explorer-table-detail/shared-ui";
import {
  describePostgresIndexMethod,
  normalizeIndexMethod,
} from "@/features/data-explorer/postgres/index-method-display";
import type { useListTableIndexesQuery } from "@/hooks/api/table/structure";
import { formatBytes } from "@/lib/resources/format";
import type {
  TableIndex,
  Table as TableProto,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import { createIndexSql, getIndexKeyParts } from "./index-definition";

const INDEX_METHOD_ICONS: Record<string, LucideIcon> = {
  bloom: Sparkles,
  brin: Rows3,
  btree: GitBranch,
  gin: ListTree,
  gist: Boxes,
  hash: Hash,
  hnsw: RadioTower,
  ivfflat: Binary,
  rum: Search,
  spgist: Network,
};

const COMPACT_ONE_DECIMAL_THRESHOLD = 100;

const ONE_DECIMAL_SCALE = 10;

const CACHE_PERCENT_TENTHS_SCALE = 1000n;

const CACHE_HIT_DESCRIPTION =
  "PostgreSQL shared-buffer hit ratio; operating-system cache reads count as reads.";

const summarizeIndexes = (indexes: TableIndex[]) => {
  let sizeBytes = 0n;
  let scans = 0n;
  let hasUsageStats = false;
  let unusedCount = 0;
  let invalidCount = 0;

  for (const index of indexes) {
    if (index.sizeBytes > 0n) {
      sizeBytes += index.sizeBytes;
    }

    if (!index.isValid) {
      invalidCount += 1;
    }

    if (!index.hasUsageStats) {
      continue;
    }

    hasUsageStats = true;

    if (index.scanCount > 0n) {
      scans += index.scanCount;
    }

    unusedCount += Number(isIndexUnused(index));
  }

  return { sizeBytes, scans, hasUsageStats, unusedCount, invalidCount };
};

const isIndexUnused = (index: TableIndex) =>
  index.hasUsageStats && index.scanCount === 0n;

const formatCompactInteger = (value: bigint) => {
  if (value === 0n) {
    return "0";
  }

  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return value.toLocaleString();
  }

  const units = [
    { suffix: "B", value: 1_000_000_000 },
    { suffix: "M", value: 1_000_000 },
    { suffix: "k", value: 1000 },
  ] as const;

  const unit = units.find((candidate) => numeric >= candidate.value);

  if (!unit) {
    return numeric.toLocaleString();
  }

  const compact = numeric / unit.value;

  const rounded =
    compact >= COMPACT_ONE_DECIMAL_THRESHOLD
      ? Math.round(compact)
      : Math.round(compact * ONE_DECIMAL_SCALE) / ONE_DECIMAL_SCALE;

  return `${rounded.toLocaleString()}${unit.suffix}`;
};

const formatMaybeStat = (value: bigint, hasUsageStats: boolean) => {
  if (!hasUsageStats) {
    return "—";
  }

  return formatCompactInteger(value);
};

const formatCacheHit = (index: TableIndex) => {
  if (!index.hasUsageStats) {
    return "—";
  }

  const totalBlocks = index.blocksHit + index.blocksRead;

  if (totalBlocks <= 0n) {
    return "—";
  }

  const tenths =
    (index.blocksHit * CACHE_PERCENT_TENTHS_SCALE + totalBlocks / 2n) /
    totalBlocks;

  return `${(Number(tenths) / ONE_DECIMAL_SCALE).toLocaleString()}%`;
};

const IndexSummaryStrip = ({
  heapSizeBytes,
  indexes,
}: {
  heapSizeBytes: bigint | undefined;
  indexes: TableIndex[];
}) => {
  const { sizeBytes, scans, hasUsageStats, unusedCount, invalidCount } =
    summarizeIndexes(indexes);

  const segments = [
    `${indexes.length.toLocaleString()} ${indexes.length === 1 ? "index" : "indexes"}`,
    `${formatBytes(sizeBytes)} total vs heap ${formatBytes(heapSizeBytes)}`,
  ];

  if (hasUsageStats) {
    segments.push(`${formatCompactInteger(scans)} scans since stats reset`);

    if (unusedCount > 0) {
      segments.push(`${unusedCount.toLocaleString()} unused`);
    }
  } else {
    segments.push("usage stats unavailable");
  }

  return (
    <p
      className="font-mono text-xs text-muted-foreground"
      data-querylane-slot="index-summary-strip"
    >
      {segments.join(" · ")}
      {invalidCount > 0 ? (
        <span className="text-destructive">
          {` · ${invalidCount.toLocaleString()} INVALID`}
        </span>
      ) : null}
    </p>
  );
};

const IndexNameCell = ({ index }: { index: TableIndex }) => (
  <div className="flex min-w-0 items-center gap-1.5">
    <span className="truncate font-mono text-xs font-semibold text-foreground">
      {index.indexName || "unnamed_index"}
    </span>
    {index.isUnique ? (
      <Pill size="sm" tone="emerald">
        Unique
      </Pill>
    ) : null}
    {isIndexUnused(index) ? (
      <Pill
        size="sm"
        title="No scans since the last statistics reset"
        tone="amber"
      >
        Unused
      </Pill>
    ) : null}
    {index.isValid ? null : (
      <Pill size="sm" title="Index is marked INVALID in pg_index" tone="amber">
        Invalid
      </Pill>
    )}
  </div>
);

const formatIndexColumnsLabel = (index: TableIndex) => {
  const keyParts = getIndexKeyParts(index);

  return keyParts.length > 0 ? `(${keyParts.join(", ")})` : "—";
};

const IndexColumnsCell = ({ index }: { index: TableIndex }) => {
  const columnsLabel = formatIndexColumnsLabel(index);

  const includeLabel =
    index.includedColumns.length > 0
      ? ` INCLUDE (${index.includedColumns.join(", ")})`
      : "";

  const whereLabel = index.predicate ? ` WHERE ${index.predicate}` : "";

  return (
    <span
      className="block max-w-[28rem] truncate"
      title={`${columnsLabel}${includeLabel}${whereLabel}`}
    >
      {columnsLabel}
      {includeLabel || whereLabel ? (
        <span className="text-muted-foreground">
          {includeLabel}
          {whereLabel}
        </span>
      ) : null}
    </span>
  );
};

const CacheHitHeader = () => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button
          aria-label={`Cache hit. ${CACHE_HIT_DESCRIPTION}`}
          className="h-auto cursor-help"
          presentation="reference"
          size="sm"
          type="button"
          variant="link"
        />
      }
    >
      Cache hit
    </TooltipTrigger>
    <TooltipContent>{CACHE_HIT_DESCRIPTION}</TooltipContent>
  </Tooltip>
);

const buildIndexInventoryColumns = ({
  schemaName,
  tableName,
}: {
  schemaName: string;
  tableName: string;
}) =>
  [
    {
      accessorFn: (row) => row.indexName,
      cell: ({ row }) => <IndexNameCell index={row.original} />,
      header: ({ column }) => (
        <SortableHeader column={column}>Name</SortableHeader>
      ),
      id: "name",
    },
    {
      accessorFn: (row) => normalizeIndexMethod(row.method),
      cell: ({ row }) => <IndexMethodBadge method={row.original.method} />,
      header: ({ column }) => (
        <SortableHeader column={column}>Method</SortableHeader>
      ),
      id: "method",
    },
    {
      accessorFn: (row) => formatIndexColumnsLabel(row),
      cell: ({ row }) => <IndexColumnsCell index={row.original} />,
      header: "Columns",
      id: "columns",
      meta: {
        cellClassName: "font-mono text-xs",
      },
    },
    {
      accessorFn: (row) => (row.hasUsageStats ? Number(row.scanCount) : -1),
      cell: ({ row }) =>
        formatMaybeStat(row.original.scanCount, row.original.hasUsageStats),
      header: ({ column }) => (
        <SortableHeader column={column}>Scans</SortableHeader>
      ),
      id: "scans",
      meta: {
        cellClassName: "text-right font-mono text-xs tabular-nums",
        headerClassName: "text-right",
      },
    },
    {
      cell: ({ row }) => formatCacheHit(row.original),
      enableSorting: false,
      header: () => <CacheHitHeader />,
      id: "cacheHit",
      meta: {
        cellClassName: "text-right font-mono text-muted-foreground text-xs",
        headerClassName: "text-right",
      },
    },
    {
      accessorFn: (row) => Number(row.sizeBytes),
      cell: ({ row }) => formatBytes(row.original.sizeBytes),
      header: ({ column }) => (
        <SortableHeader column={column}>Size</SortableHeader>
      ),
      id: "size",
      meta: {
        cellClassName: "text-right font-mono text-xs tabular-nums",
        headerClassName: "text-right",
      },
    },
    {
      cell: ({ row }) => (
        <CopyIconButton
          ariaLabel="Copy CREATE INDEX SQL"
          value={createIndexSql({ index: row.original, schemaName, tableName })}
        />
      ),
      enableSorting: false,
      header: () => <span className="sr-only">Actions</span>,
      id: "actions",
      meta: {
        cellClassName: "w-10 text-right",
      },
    },
  ] satisfies DataTableColumnDef<TableIndex>[];

const IndexMethodBadge = ({ method }: { method: string }) => {
  const methodMeta = describePostgresIndexMethod(method);
  const Icon = INDEX_METHOD_ICONS[normalizeIndexMethod(method)] ?? Table2;

  return (
    <Badge
      presentation="index"
      title={`${methodMeta.label}. ${methodMeta.summary}`}
      variant="outline"
    >
      <Icon aria-hidden="true" className="size-3" />
      {normalizeIndexMethod(method)}
    </Badge>
  );
};

const IndexesTab = ({
  heapSizeBytes,
  query,
  schemaName,
  table,
  tableName,
}: {
  heapSizeBytes?: bigint | undefined;
  query: ReturnType<typeof useListTableIndexesQuery>;
  schemaName: string;
  table: TableProto | undefined;
  tableName: string;
}) => {
  const [methodFilters, setMethodFilters] = useState<string[]>([]);
  const toolbar = deriveMetadataToolbar([query]);

  if (query.error) {
    return (
      <TabError
        errors={[
          {
            endpoint: "ListTableIndexes",
            error: query.error,
            label: "Indexes",
          },
        ]}
        onRetry={toolbar.handleRetry}
        tab="indexes"
      />
    );
  }

  if (!query.data || query.isLoading) {
    return <TabSkeleton />;
  }

  const { indexes } = query.data;
  const filteredIndexes = filterIndexesByMethod(indexes, methodFilters);

  return (
    <div className="flex flex-col gap-3">
      {indexes.length > 0 ? (
        <IndexSummaryStrip
          heapSizeBytes={heapSizeBytes ?? table?.sizeBytes}
          indexes={indexes}
        />
      ) : null}
      <MetadataTabResult
        category="indexes"
        columns={buildIndexInventoryColumns({ schemaName, tableName })}
        data={filteredIndexes}
        filterColumn="name"
        filterPlaceholder="Search indexes…"
        filters={
          <FacetFilterBar
            filters={[
              {
                handleSelectedValuesChange: setMethodFilters,
                label: "Method",
                options: presentIndexMethodOptions(indexes),
                selectedValues: methodFilters,
              },
            ]}
          />
        }
        hasUnfilteredData={indexes.length > 0}
        tableKey="data-explorer-table-indexes"
        toolbar={toolbar}
      />
    </div>
  );
};

export { IndexesTab };
