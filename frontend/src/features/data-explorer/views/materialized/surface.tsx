import { CircleCheck, Rows3, TriangleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/querylane-ui/feedback/alert";
import { Tabs, TabsContent } from "@/components/querylane-ui/layout/tabs";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { ColumnsTab } from "@/features/data-explorer/explorer-table-detail/column/columns-tab";
import { IndexesTab } from "@/features/data-explorer/explorer-table-detail/indexes-tab";
import { formatRows } from "@/features/data-explorer/format-rows";
import {
  ObjectDetailTabsBar,
  ObjectDetailTabTrigger,
} from "@/features/data-explorer/objects/detail-chrome";
import { OBJECT_DETAIL_PANEL_PADDED_CLASS } from "@/features/data-explorer/objects/detail-panel-classes";
import { HeaderStat } from "@/features/data-explorer/objects/tag-styles";
import type {
  useListTableColumnsQuery,
  useListTableConstraintsQuery,
  useListTableIndexesQuery,
} from "@/hooks/api/table/structure";
import type { useListViewDependenciesQuery } from "@/hooks/api/view/queries";
import {
  formatBytes,
  normalizeEstimatedRowCount,
} from "@/lib/resources/format";
import type { TableIndex } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { DefinitionCard } from "../definition-card";
import { ViewHeader } from "../header";
import { DependenciesTab } from "./dependencies";
import type { ConcurrentRefreshReadiness } from "./readiness";
import { refreshReadinessLabel } from "./readiness";
import { MaterializedRefreshControl } from "./refresh-control";

import {
  isMaterializedViewTab,
  MATERIALIZED_VIEW_TABS,
  type MaterializedViewTab,
} from "./tabs";

function ConcurrentReadinessAlert({
  readiness,
}: {
  readiness: ConcurrentRefreshReadiness;
}) {
  if (readiness === "checking" || readiness === "unavailable") {
    return null;
  }

  if (readiness === "ready") {
    return (
      <Alert>
        <CircleCheck />
        <AlertTitle>Concurrent refresh ready</AlertTitle>
        <AlertDescription>
          A valid plain-column unique index allows reads to continue during
          refresh.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert>
      <TriangleExclamationPoint />
      <AlertTitle>Standard refresh only</AlertTitle>
      <AlertDescription>
        Add a valid, non-partial unique index over plain columns to enable
        concurrent refresh.
      </AlertDescription>
    </Alert>
  );
}

function MaterializedViewHeader({
  indexCount,
  indexesLoaded,
  readiness,
  schemaName,
  view,
  viewName,
}: {
  indexCount: number;
  indexesLoaded: boolean;
  readiness: ConcurrentRefreshReadiness;
  schemaName: string | undefined;
  view: View;
  viewName: string;
}) {
  return (
    <ViewHeader
      actions={
        <MaterializedRefreshControl
          name={view.name}
          readiness={readiness}
          viewName={viewName}
        />
      }
      schemaName={schemaName}
      stats={
        <>
          <HeaderStat
            label="Rows"
            value={`≈${formatRows(normalizeEstimatedRowCount(view.rowCount))}`}
          />
          <HeaderStat label="Size" value={formatBytes(view.sizeBytes)} />
          <HeaderStat
            label="Populated"
            value={view.isPopulated ? "Yes" : "No"}
          />
          <HeaderStat
            label="Indexes"
            value={indexesLoaded ? indexCount.toLocaleString() : "—"}
          />
          <HeaderStat
            label="Refresh"
            value={refreshReadinessLabel(readiness)}
          />
        </>
      }
      view={view}
      viewName={viewName}
    />
  );
}

function MaterializedDataPanel({
  grid,
  isPopulated,
}: {
  grid: ReactNode;
  isPopulated: boolean;
}) {
  if (isPopulated) {
    return grid;
  }

  return (
    <div className={OBJECT_DETAIL_PANEL_PADDED_CLASS}>
      <EmptyStatePanel
        description="Refresh this materialized view before reading its stored rows."
        icon={Rows3}
        title="No stored rows"
      />
    </div>
  );
}

function MaterializedViewTabs({
  activeTab,
  columnsQuery,
  constraintsQuery,
  copyableDefinition,
  databaseId,
  dependenciesQuery,
  grid,
  indexesQuery,
  instanceId,
  onTabChange,
  readiness,
  schemaName,
  tabCounts,
  view,
  viewName,
}: {
  activeTab: MaterializedViewTab;
  columnsQuery: ReturnType<typeof useListTableColumnsQuery>;
  constraintsQuery: ReturnType<typeof useListTableConstraintsQuery>;
  copyableDefinition: string;
  databaseId: string | undefined;
  dependenciesQuery: ReturnType<typeof useListViewDependenciesQuery>;
  grid: ReactNode;
  indexesQuery: ReturnType<typeof useListTableIndexesQuery>;
  instanceId: string | undefined;
  onTabChange: (tab: MaterializedViewTab) => void;
  readiness: ConcurrentRefreshReadiness;
  schemaName: string | undefined;
  tabCounts: Record<MaterializedViewTab, number | undefined>;
  view: View;
  viewName: string;
}) {
  return (
    <Tabs
      className="min-h-0 w-full min-w-0 flex-1 flex-col"
      onValueChange={(value: string | null) => {
        if (value === null) {
          return;
        }

        if (isMaterializedViewTab(value)) {
          onTabChange(value);
        }
      }}
      presentation="flush"
      value={activeTab}
    >
      <ObjectDetailTabsBar>
        {MATERIALIZED_VIEW_TABS.map((definition) => (
          <ObjectDetailTabTrigger
            count={tabCounts[definition.value]}
            key={definition.value}
            label={definition.label}
            value={definition.value}
          />
        ))}
      </ObjectDetailTabsBar>
      {view.comment ? (
        <p className="shrink-0 border-b bg-muted/20 px-4 py-2 text-xs text-muted-foreground sm:px-5">
          {view.comment}
        </p>
      ) : null}
      <TabsContent presentation="object-fill" value="data">
        <MaterializedDataPanel grid={grid} isPopulated={view.isPopulated} />
      </TabsContent>
      <TabsContent presentation="object-padded" value="columns">
        <ColumnsTab
          columnsQuery={columnsQuery}
          constraintsQuery={constraintsQuery}
          indexesQuery={indexesQuery}
        />
      </TabsContent>
      <TabsContent presentation="object-padded" value="indexes">
        <div className="flex flex-col gap-3">
          <ConcurrentReadinessAlert readiness={readiness} />
          <IndexesTab
            heapSizeBytes={view.sizeBytes}
            query={indexesQuery}
            schemaName={schemaName ?? ""}
            table={undefined}
            tableName={viewName}
          />
        </div>
      </TabsContent>
      <TabsContent presentation="object-padded" value="dependencies">
        <DependenciesTab
          databaseId={databaseId}
          instanceId={instanceId}
          query={dependenciesQuery}
        />
      </TabsContent>
      <TabsContent presentation="object-padded" value="definition">
        <DefinitionCard definition={copyableDefinition} />
      </TabsContent>
    </Tabs>
  );
}

function MaterializedViewSurface({
  activeTab,
  columnsQuery,
  constraintsQuery,
  copyableDefinition,
  databaseId,
  dependenciesQuery,
  grid,
  indexes,
  indexesQuery,
  instanceId,
  onTabChange,
  readiness,
  schemaName,
  tabCounts,
  view,
  viewName,
}: {
  activeTab: MaterializedViewTab;
  columnsQuery: ReturnType<typeof useListTableColumnsQuery>;
  constraintsQuery: ReturnType<typeof useListTableConstraintsQuery>;
  copyableDefinition: string;
  databaseId: string | undefined;
  dependenciesQuery: ReturnType<typeof useListViewDependenciesQuery>;
  grid: ReactNode;
  indexes: readonly TableIndex[];
  indexesQuery: ReturnType<typeof useListTableIndexesQuery>;
  instanceId: string | undefined;
  onTabChange: (tab: MaterializedViewTab) => void;
  readiness: ConcurrentRefreshReadiness;
  schemaName: string | undefined;
  tabCounts: Record<MaterializedViewTab, number | undefined>;
  view: View;
  viewName: string;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <MaterializedViewHeader
        indexCount={indexes.length}
        indexesLoaded={indexesQuery.data !== undefined}
        readiness={readiness}
        schemaName={schemaName}
        view={view}
        viewName={viewName}
      />
      <MaterializedViewTabs
        activeTab={activeTab}
        columnsQuery={columnsQuery}
        constraintsQuery={constraintsQuery}
        copyableDefinition={copyableDefinition}
        databaseId={databaseId}
        dependenciesQuery={dependenciesQuery}
        grid={grid}
        indexesQuery={indexesQuery}
        instanceId={instanceId}
        onTabChange={onTabChange}
        readiness={readiness}
        schemaName={schemaName}
        tabCounts={tabCounts}
        view={view}
        viewName={viewName}
      />
    </div>
  );
}

export { MaterializedViewSurface };
