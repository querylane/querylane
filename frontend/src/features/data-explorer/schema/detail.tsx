import { Database as DatabaseIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { Tabs, TabsContent } from "@/components/querylane-ui/layout/tabs";
import { Skeleton } from "@/components/ui/feedback/skeleton";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import { CatalogSyncNotice } from "@/features/data-explorer/catalog/sync-notice";
import { formatRows } from "@/features/data-explorer/format-rows";
import {
  ObjectDetailHeader,
  ObjectDetailTabsBar,
  ObjectDetailTabTrigger,
} from "@/features/data-explorer/objects/detail-chrome";
import { HeaderStat } from "@/features/data-explorer/objects/tag-styles";
import type { SchemaDetailTab } from "@/features/data-explorer/schema/detail-tab";
import type { catalogSyncNotice } from "@/features/data-explorer/use-data-explorer-state";
import {
  formatBytes,
  normalizeEstimatedRowCount,
} from "@/lib/resources/format";
import type { Table } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { SchemaObjectsTable } from "./objects-table";

const ExplorerSchemaMap = lazy(() =>
  import("./map/explorer-schema-map").then(({ ExplorerSchemaMap: map }) => ({
    default: map,
  }))
);

const ZERO_BYTES = 0n;

function countStat(count: number, hasMore: boolean) {
  return hasMore ? `${count.toLocaleString()}+` : count.toLocaleString();
}

function lowerBoundStat(formatted: string, hasMore: boolean) {
  return hasMore ? `≥ ${formatted}` : formatted;
}

const LOADING_SKELETON_KEYS = Array.from(
  { length: 8 },
  (_, index) => `schema-object-skeleton-${index + 1}`
);

const EMPTY_SCHEMA_SUMMARIES: SchemaSummary[] = [];

function noopSchemaTabChange(_tab: SchemaDetailTab) {
  return null;
}

function SchemaObjectsLoading() {
  return (
    <div
      aria-label="Loading objects"
      className="flex flex-col gap-2 rounded-lg border border-border p-3"
      role="status"
    >
      <span className="sr-only">Loading objects</span>
      {LOADING_SKELETON_KEYS.map((key) => (
        <Skeleton aria-hidden="true" className="h-7 w-full" key={key} />
      ))}
    </div>
  );
}

function isSchemaDetailLoading({
  tableCount,
  tablesError,
  tablesLoading,
  viewCount,
  viewsError,
  viewsLoading,
}: {
  tableCount: number;
  tablesError: unknown;
  tablesLoading: boolean;
  viewCount: number;
  viewsError: unknown;
  viewsLoading: boolean;
}) {
  return (
    (tablesLoading || viewsLoading) &&
    tableCount === 0 &&
    viewCount === 0 &&
    !(Boolean(tablesError) || Boolean(viewsError))
  );
}

function hasSchemaLoadError(tablesError: unknown, viewsError: unknown) {
  return Boolean(Boolean(tablesError) || viewsError);
}

function SchemaDetailNotices({
  hasObjectsError,
  tablesSyncNotice,
}: {
  hasObjectsError: boolean;
  tablesSyncNotice: ReturnType<typeof catalogSyncNotice> | undefined;
}) {
  if (!(tablesSyncNotice || hasObjectsError)) {
    return null;
  }

  return (
    <div className="flex shrink-0 flex-col gap-3 px-4 pt-3 sm:px-5">
      {tablesSyncNotice ? (
        <CatalogSyncNotice notice={tablesSyncNotice} surface="detail" />
      ) : null}
      {hasObjectsError ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-(length:--text-caption) text-destructive">
          Failed to load some objects in this schema. Refresh the page to try
          again.
        </div>
      ) : null}
    </div>
  );
}

function SchemaDetail({
  activeTab = "objects",
  databaseId = "",
  hasMoreTables = false,
  hasMoreViews = false,
  instanceId = "",
  onSelectTable,
  onSelectTableInSchema,
  onSelectView,
  onTabChange = noopSchemaTabChange,
  owner,
  schemas = EMPTY_SCHEMA_SUMMARIES,
  schemaName,
  tables,
  tablesError,
  tablesLoading,
  tablesSyncNotice,
  views,
  viewsError,
  viewsLoading,
}: {
  activeTab?: SchemaDetailTab;
  databaseId?: string;
  hasMoreTables?: boolean;
  hasMoreViews?: boolean;
  instanceId?: string;
  onSelectTable: (name: string) => void;
  onSelectTableInSchema?: (schemaName: string, name: string) => void;
  onSelectView: (name: string) => void;
  onTabChange?: (tab: SchemaDetailTab) => void;
  owner: string;
  schemas?: SchemaSummary[];
  schemaName: string;
  tables: Table[];
  tablesError: unknown;
  tablesLoading: boolean;
  tablesSyncNotice?: ReturnType<typeof catalogSyncNotice>;
  views: View[];
  viewsError: unknown;
  viewsLoading: boolean;
}) {
  const totalSizeBytes =
    tables.reduce((sum, table) => sum + table.sizeBytes, ZERO_BYTES) +
    views.reduce((sum, view) => sum + view.sizeBytes, ZERO_BYTES);

  const totalRows = tables.reduce(
    (sum, table) => sum + normalizeEstimatedRowCount(table.rowCount),
    0
  );

  const isLoading = isSchemaDetailLoading({
    tableCount: tables.length,
    tablesError,
    tablesLoading,
    viewCount: views.length,
    viewsError,
    viewsLoading,
  });

  const mapSchemas = [
    schemas.find((schema) => schema.name === schemaName) ?? {
      id: schemaName,
      name: schemaName,
      owner,
    },
  ];

  const handleSelectTableInSchema =
    onSelectTableInSchema ??
    ((_schemaName: string, name: string) => {
      onSelectTable(name);
    });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ObjectDetailHeader
        icon={DatabaseIcon}
        iconClassName="bg-positive-500/10 text-positive-600 dark:text-positive-400"
        stats={
          <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto sm:shrink-0 sm:items-center sm:gap-5">
            <HeaderStat
              label="Tables"
              loading={isLoading}
              value={countStat(tables.length, hasMoreTables)}
            />
            <HeaderStat
              label="Views"
              loading={isLoading}
              value={countStat(views.length, hasMoreViews)}
            />
            <HeaderStat
              label="Total size"
              loading={isLoading}
              value={lowerBoundStat(formatBytes(totalSizeBytes), hasMoreTables)}
            />
            <HeaderStat
              label="Estimated rows"
              loading={isLoading}
              value={lowerBoundStat(formatRows(totalRows), hasMoreTables)}
            />
          </div>
        }
        subtitle={owner ? `schema · owner: ${owner}` : "schema"}
        title={schemaName}
        titleAriaLabel={schemaName}
      />

      <SchemaDetailNotices
        hasObjectsError={hasSchemaLoadError(tablesError, viewsError)}
        tablesSyncNotice={tablesSyncNotice}
      />

      <Tabs
        className="min-h-0 flex-1 flex-col"
        onValueChange={(next: string | null) => {
          if (next === null) {
            return;
          }

          if (next === "objects" || next === "map") {
            onTabChange(next);
          }
        }}
        presentation="flush"
        value={activeTab}
      >
        <ObjectDetailTabsBar>
          <ObjectDetailTabTrigger
            count={isLoading ? undefined : tables.length + views.length}
            label="Objects"
            value="objects"
          />
          <ObjectDetailTabTrigger label="Schema map" value="map" />
        </ObjectDetailTabsBar>
        <TabsContent presentation="object-padded" value="objects">
          {isLoading ? (
            <SchemaObjectsLoading />
          ) : (
            <SchemaObjectsTable
              onSelectTable={onSelectTable}
              onSelectView={onSelectView}
              tables={tables}
              views={views}
            />
          )}
        </TabsContent>
        <TabsContent
          className="min-h-0 flex-1 overflow-y-auto"
          presentation="inspector"
          value="map"
        >
          {activeTab === "map" ? (
            <Suspense
              fallback={
                <div
                  className="flex min-h-0 flex-1 flex-col gap-2 p-4"
                  role="status"
                >
                  <span className="sr-only">Loading schema map</span>
                  <Skeleton aria-hidden="true" className="h-8 w-40" />
                  <Skeleton aria-hidden="true" className="h-64 w-full" />
                </div>
              }
            >
              <ExplorerSchemaMap
                activeSchemaName={schemaName}
                databaseId={databaseId}
                enabled={true}
                instanceId={instanceId}
                key={schemaName}
                onSelectTable={handleSelectTableInSchema}
                schemas={mapSchemas}
              />
            </Suspense>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export { SchemaDetail };
