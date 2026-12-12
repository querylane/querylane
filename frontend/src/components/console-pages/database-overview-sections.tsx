import { Link } from "@tanstack/react-router";
import {
  Check,
  Database as DatabaseIcon,
  Gauge,
  HardDrive,
  Layers,
  Rows3,
  Table2,
  Trash2,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import {
  formatMs,
  ratioToPercent,
  toSortedSchemas,
} from "@/components/console-pages/database-overview-model";
import {
  DeltaChip,
  InlineMeter,
  KpiTile,
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
  StatusChip,
  ValueSkeleton,
} from "@/components/console-pages/overview-kit";
import { OVERVIEW_FOOTER_LINK_CLASS } from "@/components/console-pages/overview-kit-classes";
import { Button } from "@/components/querylane-ui/button";
import { CopyIconButton } from "@/components/ui/copy-icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRows } from "@/features/data-explorer/format-rows";
import type {
  CatalogObject,
  CatalogSchema,
  DatabaseCatalogResult,
} from "@/hooks/api/database-catalog";
import { formatBytes, parseResourceLeafId } from "@/lib/console-resources";
import { formatTrend, sparklineValues } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import type {
  Database,
  DatabaseQueryInsights,
} from "@/protogen/querylane/console/v1alpha1/database_pb";
import type { MetricSeries } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

const EXPLORER_ROUTE =
  "/instances/$instanceId/databases/$databaseId/explorer" as const;
const DATABASE_ROUTE = "/instances/$instanceId/databases/$databaseId" as const;
const INSTANCE_ROUTE = "/instances/$instanceId" as const;
const LOADING_ROW_KEYS = ["first", "second", "third", "fourth"] as const;
const MAX_DATABASE_ROWS = 8;
const MAX_SCHEMA_ROWS = 12;
const FULL_SHARE = 100;
const PG_STAT_STATEMENTS_DDL = "CREATE EXTENSION pg_stat_statements;";

/**
 * Rank colours for the storage breakdown, in the CVD-validated order the
 * palette defines. Schemas past the fifth, and every system schema, share
 * the neutral "other" swatch so the bar never pretends to more precision.
 */
const SCHEMA_SWATCHES = [
  "bg-viz-cat-1",
  "bg-viz-cat-2",
  "bg-viz-cat-3",
  "bg-viz-cat-4",
  "bg-viz-cat-5",
] as const;
const OTHER_SWATCH = "bg-viz-cat-other";

interface ExplorerParams {
  databaseId: string;
  instanceId: string;
}

interface RankedSchema {
  schema: CatalogSchema;
  swatch: string;
}

function CardLoadingRows({ label }: { label: string }) {
  return (
    <div aria-label={label} className="flex flex-col gap-2" role="status">
      <span className="sr-only">{label}</span>
      {LOADING_ROW_KEYS.map((key) => (
        <Skeleton aria-hidden="true" className="h-7 w-full" key={key} />
      ))}
    </div>
  );
}

function formatCatalogCount(count: number, partial: boolean): string {
  return `${count.toLocaleString()}${partial ? "+" : ""}`;
}

function formatCatalogMeasure(value: string, partial: boolean): string {
  return partial ? `≥ ${value}` : value;
}

function lastValue(values: number[]): number | null {
  return values.length > 0 ? (values.at(-1) ?? null) : null;
}

// ————————————————————————————————————————————————————————————————
// KPI tiles

function DatabaseKpiTiles({
  catalog,
  deadTuplesSeries,
  isPending,
  liveTuplesSeries,
}: {
  catalog: DatabaseCatalogResult | undefined;
  deadTuplesSeries: MetricSeries | undefined;
  isPending: boolean;
  liveTuplesSeries: MetricSeries | undefined;
}) {
  const totals = catalog?.totals;
  const objectsPartial = Boolean(catalog?.coverage.objectsPartial);
  const deadValues = sparklineValues(deadTuplesSeries);
  const deadNow = lastValue(deadValues);
  const liveTrend = formatTrend(liveTuplesSeries?.delta);
  const deadTrend = formatTrend(deadTuplesSeries?.delta);
  const pending = isPending ? <ValueSkeleton /> : null;
  const tableCount = totals
    ? formatCatalogCount(totals.tableCount, objectsPartial)
    : "Not loaded";
  const rowCount = totals
    ? formatCatalogMeasure(formatRows(totals.estimatedRows), objectsPartial)
    : "Not loaded";

  return (
    <>
      <KpiTile
        caption={
          totals
            ? `${formatCatalogCount(totals.viewCount, objectsPartial)} views`
            : undefined
        }
        className="md:col-span-4"
        icon={Table2}
        label="Tables"
        value={pending ?? tableCount}
      />
      <KpiTile
        caption="estimated, across user tables"
        className="md:col-span-4"
        delta={liveTrend ? <DeltaChip suffix="24h" trend={liveTrend} /> : null}
        icon={Rows3}
        label="Rows"
        sparklineValues={sparklineValues(liveTuplesSeries)}
        value={pending ?? rowCount}
      />
      <KpiTile
        caption={deadNow === 0 ? "nothing awaiting vacuum" : "awaiting vacuum"}
        className="md:col-span-4"
        delta={
          deadTrend ? (
            <DeltaChip
              polarity="lower-is-better"
              suffix="24h"
              trend={deadTrend}
            />
          ) : null
        }
        icon={Trash2}
        label="Dead tuples"
        sparklineValues={deadValues}
        value={deadNow === null ? "Not reported" : formatRows(deadNow)}
      />
    </>
  );
}

// ————————————————————————————————————————————————————————————————
// Storage by schema (hero)

function rankedSchemas(
  catalog: DatabaseCatalogResult | undefined
): RankedSchema[] {
  let userRank = 0;
  return toSortedSchemas(catalog).map((schema) => {
    let swatch: string = OTHER_SWATCH;
    if (!schema.isSystemSchema) {
      swatch = SCHEMA_SWATCHES[userRank] ?? OTHER_SWATCH;
      userRank += 1;
    }
    return { schema, swatch };
  });
}

/**
 * One stacked bar of the database's bytes: a segment per ranked user schema,
 * then everything else (smaller and system schemas) merged into one neutral
 * tail so the bar never turns into a barcode of slivers.
 */
function StorageBar({ rows, total }: { rows: RankedSchema[]; total: number }) {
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
}

const SCHEMA_GRID =
  "grid grid-cols-[minmax(0,1fr)_3rem_3rem_4.5rem] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_5rem_6rem]";

function SchemaRow({
  maxBytes,
  params,
  row,
}: {
  maxBytes: number;
  params: ExplorerParams;
  row: RankedSchema;
}) {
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
}

function StorageBySchemaBody({
  catalog,
  params,
  sizeSeries,
}: {
  catalog: DatabaseCatalogResult | undefined;
  params: ExplorerParams;
  sizeSeries: MetricSeries | undefined;
}) {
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
              formatBytes(catalog?.totals.totalSizeBytes ?? 0n),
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
}

function StorageBySchemaCard({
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
}) {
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
}

// ————————————————————————————————————————————————————————————————
// Largest tables

const OBJECT_KIND_ICONS: Record<
  CatalogObject["kind"],
  ComponentType<{ className?: string }>
> = {
  table: Table2,
  view: Layers,
};

function TopTableRow({
  maxBytes,
  object,
  params,
}: {
  maxBytes: number;
  object: CatalogObject;
  params: ExplorerParams;
}) {
  const KindIcon = OBJECT_KIND_ICONS[object.kind];
  return (
    <Link
      className="-mx-2 flex flex-col gap-1.5 rounded-lg p-2 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      params={params}
      search={{
        category: object.kind === "view" ? "views" : "tables",
        name: object.objectId,
        schema: object.schemaId,
      }}
      to={EXPLORER_ROUTE}
    >
      <span className="flex items-center gap-2.5">
        <KindIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <code className="min-w-0 flex-1 truncate font-mono text-(length:--text-caption)">
          <span className="text-muted-foreground">{object.schemaId}.</span>
          <span className="font-medium text-foreground">{object.objectId}</span>
        </code>
        <span className="shrink-0 font-medium text-(length:--text-caption) text-foreground tabular-nums">
          {formatBytes(object.sizeBytes)}
        </span>
      </span>
      <InlineMeter
        className="ml-6"
        fillClassName="bg-chart-1/50"
        max={maxBytes}
        value={Number(object.sizeBytes)}
      />
    </Link>
  );
}

function TopTablesBody({
  isPending,
  objects,
  params,
  partial,
}: {
  isPending: boolean;
  objects: CatalogObject[];
  params: ExplorerParams;
  partial: boolean;
}) {
  if (isPending) {
    return <CardLoadingRows label="Loading objects" />;
  }
  if (objects.length === 0) {
    return (
      <p className="text-(length:--text-caption) text-muted-foreground">
        {partial
          ? "No user tables or views appear in this catalog sample."
          : "No user tables or views found."}
      </p>
    );
  }
  const maxBytes = Math.max(0, ...objects.map((o) => Number(o.sizeBytes)));
  return (
    <div className="flex flex-col">
      {objects.map((object) => (
        <TopTableRow
          key={object.name}
          maxBytes={maxBytes}
          object={object}
          params={params}
        />
      ))}
    </div>
  );
}

function TopTablesCard({
  className,
  isPending,
  objects,
  params,
  partial,
}: {
  className?: string;
  isPending: boolean;
  objects: CatalogObject[];
  params: ExplorerParams;
  partial: boolean;
}) {
  let meta: string | undefined;
  if (!isPending) {
    meta = partial ? "partial sample" : "by size";
  }
  return (
    <OverviewCard className={className}>
      <OverviewCardHeader icon={Table2} meta={meta} title="Largest tables" />
      <OverviewCardBody>
        <TopTablesBody
          isPending={isPending}
          objects={objects}
          params={params}
          partial={partial}
        />
      </OverviewCardBody>
    </OverviewCard>
  );
}

// ————————————————————————————————————————————————————————————————
// Slowest queries

/**
 * With statistics off the card is a single setup row, not a centred
 * illustration: it explains, offers the one statement that fixes it, and
 * gets out of the way.
 */
function SlowQueriesSetupRow() {
  return (
    <OverviewCardBody className="flex flex-col gap-3 @[36rem]:flex-row @[36rem]:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Gauge aria-hidden="true" className="size-4 text-muted-foreground" />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="text-sm font-medium text-foreground">
            Query statistics are off
          </p>
          <p className="text-(length:--text-caption) text-muted-foreground">
            Install pg_stat_statements to rank queries.
          </p>
        </div>
      </div>
      <span className="inline-flex max-w-full shrink-0 items-center gap-1 self-start rounded-lg bg-muted py-0.5 pr-0.5 pl-2.5 @[36rem]:self-center">
        <code className="truncate font-mono text-xs text-foreground">
          {PG_STAT_STATEMENTS_DDL}
        </code>
        <CopyIconButton
          ariaLabel="Copy CREATE EXTENSION statement"
          data-agent-hidden={true}
          size="icon-xs"
          value={PG_STAT_STATEMENTS_DDL}
        />
      </span>
    </OverviewCardBody>
  );
}

function SlowQueryRow({
  onOpen,
  query,
}: {
  onOpen: () => void;
  query: DatabaseQueryInsights["topQueries"][number];
}) {
  return (
    <Button
      data-agent-hidden={true}
      onClick={onOpen}
      presentation="overview-row"
      type="button"
      variant="ghost"
    >
      <span className="flex min-w-0 items-baseline gap-3">
        <code className="min-w-0 flex-1 truncate font-mono text-(length:--text-caption) text-foreground">
          {query.query || "(query text unavailable)"}
        </code>
        <span className="shrink-0 font-medium text-(length:--text-caption) text-foreground tabular-nums">
          {formatMs(query.meanTimeMs)}
          <span className="font-normal text-muted-foreground"> mean</span>
        </span>
      </span>
      <span className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
        <span>{formatRows(Number(query.calls))} calls</span>
        <span>{formatMs(query.totalTimeMs)} total</span>
        <InlineMeter
          className="ml-auto w-24"
          max={FULL_SHARE}
          value={ratioToPercent(query.totalTimeRatio)}
        />
      </span>
    </Button>
  );
}

function SlowQueriesCard({
  className,
  insights,
  isPending,
  onOpenInsights,
}: {
  className?: string;
  insights: DatabaseQueryInsights | undefined;
  isPending: boolean;
  onOpenInsights: () => void;
}) {
  const available = insights?.queryStatsAvailable === true;
  let body: ReactNode;
  if (isPending) {
    body = (
      <OverviewCardBody>
        <CardLoadingRows label="Loading query statistics" />
      </OverviewCardBody>
    );
  } else if (insights && available) {
    body = (
      <OverviewCardBody className="flex flex-col">
        {insights.topQueries.map((query) => (
          <SlowQueryRow
            key={`${query.queryId}-${query.query}`}
            onOpen={onOpenInsights}
            query={query}
          />
        ))}
      </OverviewCardBody>
    );
  } else {
    body = <SlowQueriesSetupRow />;
  }
  return (
    <OverviewCard className={cn("@container", className)}>
      <OverviewCardHeader
        icon={Gauge}
        meta={available ? "by total execution time" : undefined}
        title="Slowest queries"
      />
      {body}
    </OverviewCard>
  );
}

// ————————————————————————————————————————————————————————————————
// Databases on this instance

function OtherDatabaseRow({
  database,
  instanceId,
  isCurrent,
}: {
  database: Database;
  instanceId: string;
  isCurrent: boolean;
}) {
  return (
    <Link
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "-mx-2 flex min-h-9 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        isCurrent && "bg-muted/60"
      )}
      params={{
        databaseId: parseResourceLeafId(database.name),
        instanceId,
      }}
      to={DATABASE_ROUTE}
    >
      <DatabaseIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-muted-foreground"
      />
      <code className="min-w-0 flex-1 truncate font-mono font-medium text-(length:--text-caption) text-foreground">
        {database.displayName}
      </code>
      {database.isSystemDatabase ? (
        <StatusChip tone="muted">System</StatusChip>
      ) : null}
      {isCurrent ? (
        <Check
          aria-hidden="true"
          className="size-3.5 shrink-0 text-foreground"
        />
      ) : null}
    </Link>
  );
}

function OtherDatabasesCard({
  className,
  currentDatabaseId,
  databases,
  instanceId,
  isPending,
}: {
  className?: string;
  currentDatabaseId: string;
  databases: Database[];
  instanceId: string;
  isPending: boolean;
}) {
  const visible = databases.slice(0, MAX_DATABASE_ROWS);
  const overflow = databases.length - visible.length;
  return (
    <OverviewCard className={className}>
      <OverviewCardHeader
        icon={DatabaseIcon}
        meta={isPending ? undefined : String(databases.length)}
        title="Databases on this instance"
      />
      <OverviewCardBody>
        {isPending ? (
          <CardLoadingRows label="Loading databases" />
        ) : (
          <div className="flex flex-col">
            {visible.map((database) => (
              <OtherDatabaseRow
                database={database}
                instanceId={instanceId}
                isCurrent={
                  parseResourceLeafId(database.name) === currentDatabaseId
                }
                key={database.name}
              />
            ))}
          </div>
        )}
      </OverviewCardBody>
      {overflow > 0 ? (
        <Link
          className={OVERVIEW_FOOTER_LINK_CLASS}
          params={{ instanceId }}
          to={INSTANCE_ROUTE}
        >
          <OverviewFooterLinkContent>
            {overflow} more on this instance
          </OverviewFooterLinkContent>
        </Link>
      ) : null}
    </OverviewCard>
  );
}

export {
  CardLoadingRows,
  DatabaseKpiTiles,
  OtherDatabasesCard,
  SlowQueriesCard,
  StorageBySchemaCard,
  TopTablesCard,
};
