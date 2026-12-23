import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { HardDrive } from "lucide-react";
import {
  formatCatalogCount,
  formatCatalogMeasure,
} from "@/components/console-pages/database/overview/catalog-measures";
import { toSortedSchemas } from "@/components/console-pages/database/overview/database-overview-model";
import { CardLoadingRows } from "@/components/console-pages/database/overview/overview-measures";
import type { ExplorerParams } from "@/components/console-pages/database/overview/overview-routes";
import { EXPLORER_ROUTE } from "@/components/console-pages/database/overview/overview-routes";
import {
  DeltaChip,
  InlineMeter,
  StatusChip,
} from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
} from "@/components/console-pages/layout/overview-kit";
import { OVERVIEW_FOOTER_LINK_CLASS } from "@/components/console-pages/layout/overview-kit-classes";
import type {
  CatalogSchema,
  DatabaseCatalogResult,
} from "@/hooks/api/database/catalog/model";
import { formatTrend } from "@/lib/metrics/trend";
import { formatBytes } from "@/lib/resources/format";
import type { MetricSeries } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

const ZERO_BYTES = 0n;

const MAX_SCHEMA_ROWS = 12;

const SCHEMA_SWATCHES = [
  "bg-viz-cat-1",
  "bg-viz-cat-2",
  "bg-viz-cat-3",
  "bg-viz-cat-4",
  "bg-viz-cat-5",
] as const;

const OTHER_SWATCH = "bg-viz-cat-other";

interface RankedSchema {
  schema: CatalogSchema;
  swatch: string;
}

const rankedSchemas = (catalog: DatabaseCatalogResult | undefined) => {
  let userRank = 0;

  return toSortedSchemas(catalog).map((schema) => {
    let swatch: string = OTHER_SWATCH;

    if (!schema.isSystemSchema) {
      swatch = SCHEMA_SWATCHES[userRank] ?? OTHER_SWATCH;

      userRank += 1;
    }

    return { schema, swatch };
  });
};

const StorageBar = ({
  rows,
  total,
}: {
  rows: RankedSchema[];
  total: number;
}) => {
  if (total <= 0) {
    return <span className="block h-2 rounded-full bg-muted" />;
  }

  const ranked = rows.filter(
    ({ schema, swatch }) =>
      swatch !== OTHER_SWATCH && Number(schema.totalSizeBytes) > 0
  );

  const otherBytes = rows
    .filter(({ swatch }) => swatch === OTHER_SWATCH)
    .reduce((sum, { schema }) => sum + Number(schema.totalSizeBytes), 0);

  const segments = [
    ...ranked.map(({ schema, swatch }) => ({
      bytes: Number(schema.totalSizeBytes),
      key: schema.schemaId,
      swatch,
    })),
    ...(otherBytes > 0
      ? [{ bytes: otherBytes, key: "other", swatch: OTHER_SWATCH }]
      : []),
  ];

  return (
    <div
      aria-hidden="true"
      className="flex h-2 w-full gap-px overflow-hidden rounded-full"
    >
      {segments.map((segment) => (
        <span
          className={cn(
            "h-full min-w-0.5 grow-(--share) basis-0",
            segment.swatch
          )}
          key={segment.key}
          style={{ "--share": segment.bytes / total }}
        />
      ))}
    </div>
  );
};

const SCHEMA_GRID =
  "grid grid-cols-[minmax(0,1fr)_3rem_3rem_4.5rem] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_5rem_6rem]";

const SchemaRow = ({
  maxBytes,
  params,
  row,
}: {
  maxBytes: number;
  params: ExplorerParams;
  row: RankedSchema;
}) => {
  const { schema, swatch } = row;

  return (
    <Link
      className={cn(
        SCHEMA_GRID,
        "-mx-2 rounded-lg p-2 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      )}
      params={params}
      search={{ schema: schema.schemaId }}
      to={EXPLORER_ROUTE}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", swatch)}
        />
        <code
          className={cn(
            "truncate font-mono font-medium text-(length:--text-caption)",
            schema.isSystemSchema ? "text-muted-foreground" : "text-foreground"
          )}
        >
          {schema.schemaId}
        </code>
        {schema.isSystemSchema ? (
          <StatusChip tone="muted">System</StatusChip>
        ) : null}
      </span>
      <span className="text-right text-(length:--text-caption) text-muted-foreground tabular-nums">
        {schema.tableCount.toLocaleString()}
      </span>
      <span className="text-right text-(length:--text-caption) text-muted-foreground tabular-nums">
        {schema.viewCount.toLocaleString()}
      </span>
      <span className="text-right font-medium text-(length:--text-caption) text-foreground tabular-nums">
        {formatBytes(schema.totalSizeBytes)}
      </span>
      <InlineMeter
        className="hidden sm:block"
        fillClassName={swatch}
        max={maxBytes}
        value={Number(schema.totalSizeBytes)}
      />
    </Link>
  );
};

const StorageBySchemaBody = ({
  catalog,
  params,
  sizeSeries,
}: {
  catalog: DatabaseCatalogResult | undefined;
  params: ExplorerParams;
  sizeSeries: MetricSeries | undefined;
}) => {
  const rows = rankedSchemas(catalog);

  if (rows.length === 0) {
    return (
      <OverviewCardBody>
        <p className="text-(length:--text-caption) text-muted-foreground">
          {catalog?.coverage.schemasPartial === true
            ? "No schemas appear in this catalog sample."
            : "No schemas found."}
        </p>
      </OverviewCardBody>
    );
  }

  const objectsPartial = Boolean(catalog?.coverage.objectsPartial);
  const sizes = rows.map(({ schema }) => Number(schema.totalSizeBytes));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const maxBytes = Math.max(0, ...sizes);
  const sizeTrend = formatTrend(sizeSeries?.delta);
  const visible = rows.slice(0, MAX_SCHEMA_ROWS);
  const hidden = rows.length - visible.length;

  return (
    <>
      <OverviewCardBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-3xl leading-9 font-semibold tracking-tight text-foreground tabular-nums">
            {formatCatalogMeasure(
              formatBytes(catalog?.totals.totalSizeBytes ?? ZERO_BYTES),
              objectsPartial
            )}
          </span>
          {sizeTrend ? <DeltaChip suffix="24h" trend={sizeTrend} /> : null}
        </div>
        <StorageBar rows={rows} total={total} />
      </OverviewCardBody>
      <OverviewCardBody className="flex flex-col">
        <div
          aria-hidden="true"
          className={cn(
            SCHEMA_GRID,
            "border-b border-border pb-2 text-xs text-muted-foreground"
          )}
        >
          <span>Schema</span>
          <span className="text-right">Tables</span>
          <span className="text-right">Views</span>
          <span className="text-right">Size</span>
          <span className="hidden sm:block">Share</span>
        </div>
        <div className="flex flex-col pt-1">
          {visible.map((row) => (
            <SchemaRow
              key={row.schema.schemaId}
              maxBytes={maxBytes}
              params={params}
              row={row}
            />
          ))}
        </div>
      </OverviewCardBody>
      {hidden > 0 ? (
        <Link
          className={OVERVIEW_FOOTER_LINK_CLASS}
          params={params}
          to={EXPLORER_ROUTE}
        >
          <OverviewFooterLinkContent>
            {hidden} more {hidden === 1 ? "schema" : "schemas"} in the explorer
          </OverviewFooterLinkContent>
        </Link>
      ) : null}
    </>
  );
};

const StorageBySchemaCard = ({
  catalog,
  className,
  isPending,
  params,
  sizeSeries,
}: {
  catalog: DatabaseCatalogResult | undefined;
  className?: string;
  isPending: boolean;
  params: ExplorerParams;
  sizeSeries: MetricSeries | undefined;
}) => {
  let meta: string | undefined;

  if (catalog && !isPending) {
    const count = catalog.schemas.length;

    meta = `${formatCatalogCount(count, catalog.coverage.schemasPartial)} ${count === 1 ? "schema" : "schemas"}`;
  }

  return (
    <OverviewCard className={className}>
      <OverviewCardHeader
        icon={HardDrive}
        meta={meta}
        title="Storage by schema"
      />
      {isPending ? (
        <OverviewCardBody>
          <CardLoadingRows label="Loading schemas" />
        </OverviewCardBody>
      ) : (
        <StorageBySchemaBody
          catalog={catalog}
          params={params}
          sizeSeries={sizeSeries}
        />
      )}
    </OverviewCard>
  );
};

export { StorageBySchemaCard };
