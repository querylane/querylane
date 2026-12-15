import { Link } from "@tanstack/react-router";
import { Table2 } from "lucide-react";
import { Suspense, useDeferredValue, useState } from "react";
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
} from "@/features/data-explorer/objects/table-panels";
import { HeaderStat } from "@/features/data-explorer/objects/tag-styles";
import { AuthorizedTableGrid } from "@/features/data-explorer/table-data/authorized-table-grid";
import { useTableMetadata } from "@/features/data-explorer/table-metadata/queries";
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

const TableDetail = ({
  databaseId,
  initialTab = "data",
  instanceId,
  onTabChange,
  schemaName,
  table,
  tableName,
}: {
  databaseId: string;
  initialTab?: string | undefined;
  instanceId: string;
  onTabChange?: ((tab: TableDetailTab) => void) | undefined;
  schemaName: string;
  table: TableProto | undefined;
  tableName: string;
}) => {
  const resolvedUrlTab = resolveTableTab(initialTab);
  const [activeTab, setActiveTab] = useState<TableDetailTab>(resolvedUrlTab);
  const deferredTab = useDeferredValue(activeTab);

  const [previousUrlTab, setPreviousUrlTab] = useState(resolvedUrlTab);

  if (previousUrlTab !== resolvedUrlTab) {
    setPreviousUrlTab(resolvedUrlTab);

    setActiveTab(resolvedUrlTab);
  }

  const handleTabChange = (next: string | null) => {
    if (next === null || !isTableDetailTab(next)) {
      return;
    }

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

  const {
    columnsQuery,
    constraintsQuery,
    indexesQuery,
    policiesQuery,
    triggersQuery,
    partitionMetadataQuery,
  } = metadata.definition;

  const metadataLabel =
    activeTab === "data"
      ? undefined
      : metadataLastFetchedLabel(Object.values(metadata[activeTab]));

  const columnCount = columnsQuery.data?.columns.length;

  const keyRows =
    constraintsQuery.data && indexesQuery.data
      ? deriveTableKeyRows(
          constraintsQuery.data.constraints,
          indexesQuery.data.indexes
        )
      : undefined;

  const foreignKeyReferences = deriveForeignKeyReferences(
    constraintsQuery.data?.constraints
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
    <AuthorizedTableGrid
      active={activeTab === "data"}
      foreignKeyReferences={foreignKeyReferences}
      key={tableResourceName}
      name={tableResourceName}
      renderOpenReferencedTableLink={renderOpenReferencedTableLink}
    >
      {({ grid, lastFetchedLabel }) => (
        <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
          <TableDetailHeader
            columnCount={columnCount}
            lastFetchedLabel={metadataLabel ?? lastFetchedLabel}
            schemaName={schemaName}
            table={table}
            tableName={tableName}
          />

          <Tabs
            className="min-h-0 w-full min-w-0 flex-1 flex-col"
            onValueChange={handleTabChange}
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

            <TabsContent presentation="object-fill" value="data">
              {deferredTab === "data" ? (
                grid
              ) : (
                <div className="p-3">
                  <TabSkeleton />
                </div>
              )}
            </TabsContent>
            <Suspense fallback={<TabSkeleton />}>
              {TABLE_DETAIL_TABS.map(({ value }) =>
                value === "data" ? null : (
                  <TabsContent
                    key={value}
                    presentation="object-padded"
                    value={value}
                  >
                    {value === deferredTab ? (
                      <TableMetadataPanel
                        databaseId={databaseId}
                        instanceId={instanceId}
                        keyRows={keyRows}
                        metadata={metadata}
                        schemaName={schemaName}
                        tab={value}
                        table={table}
                        tableName={tableName}
                      />
                    ) : (
                      <TabSkeleton />
                    )}
                  </TabsContent>
                )
              )}
            </Suspense>
          </Tabs>
        </div>
      )}
    </AuthorizedTableGrid>
  );
};

export { TableDetail };
