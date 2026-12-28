import { Link } from "@tanstack/react-router";
import { Table2 } from "lucide-react";
import { Suspense, useState } from "react";
import type { TableGridPanel } from "@/components/data-grid/table-data-grid/table-data-grid-types";
import { buttonVariants } from "@/components/ui/buttons/variants";
import { Tabs, TabsContent } from "@/components/ui/querylane/layout/tabs";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import { deriveForeignKeyReferences } from "@/features/data-explorer/explorer-table-detail/foreign-key-references";
import { deriveTableKeyRows } from "@/features/data-explorer/explorer-table-detail/keys-model";
import { TABLE_TYPE_LABELS } from "@/features/data-explorer/explorer-table-detail/labels";
import { metadataLastFetchedLabel } from "@/features/data-explorer/explorer-table-detail/metadata";
import { TABLE_DETAIL_TABS } from "@/features/data-explorer/explorer-table-detail/options";
import { derivePartitionTabCount } from "@/features/data-explorer/explorer-table-detail/partition/model";
import { TabSkeleton } from "@/features/data-explorer/explorer-table-detail/shared-ui";
import type { TableDetailTab } from "@/features/data-explorer/explorer-table-detail/tab";
import {
  isTableDetailTab,
  resolveTableTab,
} from "@/features/data-explorer/explorer-table-detail/tab";
import { formatRows } from "@/features/data-explorer/format-rows";
import {
  ObjectDetailHeader,
  ObjectDetailTabsBar,
  ObjectDetailTabTrigger,
} from "@/features/data-explorer/objects/detail-chrome";
import {
  preloadTablePanel,
  TableMetadataPanel,
  usePanelCodePending,
} from "@/features/data-explorer/objects/table-panels";
import { HeaderStat } from "@/features/data-explorer/objects/tag-styles";
import { AuthorizedTableGrid } from "@/features/data-explorer/table-data/authorized-table-grid";
import { useTableMetadata } from "@/features/data-explorer/table-metadata/queries";
import { useDelayedFlag } from "@/hooks/use-delayed-flag";
import {
  formatBytes,
  normalizeEstimatedRowCount,
} from "@/lib/resources/format";
import { buildTableName } from "@/lib/resources/names";
import { tryParseTableQualifiedName } from "@/lib/resources/parse";
import { canPreloadRouteCode } from "@/lib/routes/router-options";
import type { Table as TableProto } from "@/protogen/querylane/console/v1alpha1/table_pb";

const TableDetailHeader = ({
  columnCount,
  lastFetchedLabel,
  schemaName,
  table,
  tableName,
}: {
  columnCount: number | undefined;
  lastFetchedLabel: string;
  schemaName: string;
  table: TableProto | undefined;
  tableName: string;
}) => {
  const typeLabel = table ? TABLE_TYPE_LABELS[table.tableType] : "";

  const rowsLabel = table
    ? `≈${formatRows(normalizeEstimatedRowCount(table.rowCount))}`
    : "—";

  const sizeLabel = formatBytes(table?.sizeBytes);
  const headerDetails: string[] = [typeLabel || "table"];

  if (columnCount !== undefined) {
    headerDetails.push(`${columnCount.toLocaleString()} columns`);
  }

  if (lastFetchedLabel) {
    headerDetails.push(lastFetchedLabel);
  }

  return (
    <ObjectDetailHeader
      icon={Table2}
      iconClassName="bg-primary/10 text-primary"
      stats={
        <>
          <HeaderStat label="Rows" value={rowsLabel} />
          <HeaderStat label="Size" value={sizeLabel} />
        </>
      }
      subtitle={
        <span className="block text-balance whitespace-normal max-sm:font-sans">
          {headerDetails.join(" · ")}
        </span>
      }
      title={tableName}
      titleAriaLabel={`${schemaName}.${tableName}`}
      titlePrefix={`${schemaName}.`}
    />
  );
};

interface TableIdentity {
  databaseId: string;
  instanceId: string;
  schemaName: string;
  table: TableProto | undefined;
  tableName: string;
}

const TableDetail = ({
  initialTab = "data",
  onTabChange,
  ...identity
}: TableIdentity & {
  initialTab?: string | undefined;
  onTabChange?: ((tab: TableDetailTab) => void) | undefined;
}) => {
  const { databaseId, instanceId, schemaName, tableName } = identity;
  const resolvedUrlTab = resolveTableTab(initialTab);
  const [activeTab, setActiveTab] = useState<TableDetailTab>(resolvedUrlTab);
  const [previousUrlTab, setPreviousUrlTab] = useState(resolvedUrlTab);

  if (previousUrlTab !== resolvedUrlTab) {
    setPreviousUrlTab(resolvedUrlTab);

    setActiveTab(resolvedUrlTab);
  }

  const handleTabChange = (next: string | null) => {
    if (next === null || !isTableDetailTab(next)) {
      return;
    }

    preloadTablePanel(next);

    setActiveTab(next);

    onTabChange?.(next);
  };

  const tableResourceName = buildTableName({
    instanceId,
    databaseId,
    schemaId: schemaName,
    tableId: tableName,
  });

  const metadata = useTableMetadata(tableResourceName);

  const foreignKeyReferences = deriveForeignKeyReferences(
    metadata.definition.constraintsQuery.data?.constraints
  );

  const renderOpenReferencedTableLink = (
    targetTableName: string,
    onNavigate: () => void
  ) => {
    const target = tryParseTableQualifiedName(targetTableName);

    if (!target) {
      return null;
    }

    const searchForReferencedTable = (previous: DataExplorerSearch) => ({
      ...previous,
      category: "tables",
      name: target.table,
      schema: target.schema,
      tab: undefined,
    });

    return (
      <Link
        className={buttonVariants({ variant: "outline" })}
        onClick={onNavigate}
        params={{ databaseId, instanceId }}
        search={searchForReferencedTable}
        to="/instances/$instanceId/databases/$databaseId/explorer"
      >
        Open table
      </Link>
    );
  };

  return (
    <AuthorizedTableGrid
      active={activeTab === "data"}
      foreignKeyReferences={foreignKeyReferences}
      key={tableResourceName}
      name={tableResourceName}
      renderOpenReferencedTableLink={renderOpenReferencedTableLink}
    >
      {(rows) => (
        <TableSurface
          activeTab={activeTab}
          identity={identity}
          metadata={metadata}
          onTabChange={handleTabChange}
          rows={rows}
        />
      )}
    </AuthorizedTableGrid>
  );
};

const useVisibleTablePanel = (
  activeTab: TableDetailTab,
  metadata: ReturnType<typeof useTableMetadata>,
  gridStatus: TableGridPanel["status"]
) => {
  const [panel, setPanel] = useState(activeTab);
  const unavailable = activeTab === "data" && gridStatus === "unavailable";
  const codePending = usePanelCodePending(unavailable ? undefined : activeTab);

  const dataPending =
    activeTab === "data"
      ? gridStatus === "loading"
      : Object.values(metadata[activeTab]).some((query) => query.isLoading);

  const loading = codePending || dataPending;

  const showLoading = useDelayedFlag(panel !== activeTab && loading, {
    minDurationMs: 0,
  });

  if (panel !== activeTab && (!loading || showLoading)) {
    setPanel(activeTab);
  }

  return { panel, loading };
};

const TableSurface = ({
  activeTab,
  identity,
  metadata,
  onTabChange,
  rows,
}: {
  activeTab: TableDetailTab;
  identity: TableIdentity;
  metadata: ReturnType<typeof useTableMetadata>;
  onTabChange: (value: string | null) => void;
  rows: TableGridPanel;
}) => {
  const { panel, loading } = useVisibleTablePanel(
    activeTab,
    metadata,
    rows.status
  );

  const {
    columnsQuery,
    constraintsQuery,
    indexesQuery,
    policiesQuery,
    triggersQuery,
    partitionMetadataQuery,
  } = metadata.definition;

  const lastFetchedLabel =
    panel === "data"
      ? rows.lastFetchedLabel
      : metadataLastFetchedLabel(Object.values(metadata[panel]));

  const columnCount = columnsQuery.data?.columns.length;

  const keyRows =
    constraintsQuery.data && indexesQuery.data
      ? deriveTableKeyRows(
          constraintsQuery.data.constraints,
          indexesQuery.data.indexes
        )
      : undefined;

  const tabCounts: Record<TableDetailTab, number | undefined> = {
    columns: columnCount,
    constraints: constraintsQuery.data?.constraints.length,
    data: undefined,
    definition: undefined,
    indexes: indexesQuery.data?.indexes.length,
    keys: keyRows?.length,
    partitions: partitionMetadataQuery.data
      ? derivePartitionTabCount(partitionMetadataQuery.data.partitionMetadata)
      : undefined,
    policies: policiesQuery.data?.policies.length,
    triggers: triggersQuery.data?.triggers.length,
  };

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <TableDetailHeader
        columnCount={columnCount}
        lastFetchedLabel={lastFetchedLabel}
        schemaName={identity.schemaName}
        table={identity.table}
        tableName={identity.tableName}
      />

      <Tabs
        aria-busy={loading}
        className="min-h-0 w-full min-w-0 flex-1 flex-col"
        onValueChange={onTabChange}
        presentation="flush"
        value={activeTab}
      >
        <ObjectDetailTabsBar>
          {TABLE_DETAIL_TABS.map(({ label, value }) => {
            const prepareTab = () => {
              if (value !== activeTab && canPreloadRouteCode()) {
                preloadTablePanel(value);
              }
            };

            return (
              <ObjectDetailTabTrigger
                count={tabCounts[value]}
                key={value}
                label={label}
                onIntent={prepareTab}
                value={value}
              />
            );
          })}
        </ObjectDetailTabsBar>

        <TabsContent
          inert={panel !== activeTab}
          key={panel}
          presentation={panel === "data" ? "object-fill" : "object-padded"}
          value={activeTab}
        >
          {panel === "data" ? (
            rows.grid
          ) : (
            <Suspense fallback={<TabSkeleton />}>
              <TableMetadataPanel
                {...identity}
                keyRows={keyRows}
                metadata={metadata}
                tab={panel}
              />
            </Suspense>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export { TableDetail };
