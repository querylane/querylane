import { useState } from "react";
import { runnableViewDefinition } from "@/features/data-explorer/explorer-view-detail-model";
import { AuthorizedTableGrid } from "@/features/data-explorer/table-data/authorized-table-grid";
import {
  useListTableColumnsQuery,
  useListTableConstraintsQuery,
  useListTableIndexesQuery,
} from "@/hooks/api/table/structure";
import { useListViewDependenciesQuery } from "@/hooks/api/view/queries";
import { QUERY_STALE_TIME } from "@/lib/query/defaults";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { getConcurrentRefreshReadiness } from "./readiness";
import { MaterializedViewSurface } from "./surface";
import type { MaterializedViewTab } from "./tabs";

const collectViewDependencies = <Dependency,>(
  data: { pages: { viewDependencies: Dependency[] }[] } | undefined
) => data?.pages.flatMap((page) => page.viewDependencies);

const MATERIALIZED_METADATA_QUERY_OPTIONS = {
  staleTime: QUERY_STALE_TIME.static,
} as const;

const MaterializedViewDetail = ({
  databaseId,
  instanceId,
  schemaName,
  view,
  viewName,
}: {
  databaseId: string | undefined;
  instanceId: string | undefined;
  schemaName: string | undefined;
  view: View;
  viewName: string;
}) => {
  const [activeTab, setActiveTab] = useState<MaterializedViewTab>("data");
  const relationInput = { parent: view.name };

  const columnsQuery = useListTableColumnsQuery(
    relationInput,
    MATERIALIZED_METADATA_QUERY_OPTIONS
  );

  const constraintsQuery = useListTableConstraintsQuery(
    relationInput,
    MATERIALIZED_METADATA_QUERY_OPTIONS
  );

  const indexesQuery = useListTableIndexesQuery(
    relationInput,
    MATERIALIZED_METADATA_QUERY_OPTIONS
  );

  const dependenciesQuery = useListViewDependenciesQuery(view.name);
  const indexes = indexesQuery.data?.indexes ?? [];

  const readiness = getConcurrentRefreshReadiness({
    indexes,
    indexesError: Boolean(indexesQuery.error),
    indexesLoaded: indexesQuery.data !== undefined,
    isPopulated: view.isPopulated,
  });

  const copyableDefinition = runnableViewDefinition({
    definition: view.definition.trim(),
    view,
    viewName,
  });

  const dependencies = collectViewDependencies(dependenciesQuery.data);

  const tabCounts: Record<MaterializedViewTab, number | undefined> = {
    columns: columnsQuery.data?.columns.length,
    data: undefined,
    definition: undefined,
    dependencies: dependenciesQuery.hasNextPage
      ? undefined
      : dependencies?.length,
    indexes: indexesQuery.data?.indexes.length,
  };

  const surfaceProps = {
    activeTab,
    columnsQuery,
    constraintsQuery,
    copyableDefinition,
    databaseId,
    dependenciesQuery,
    indexes,
    indexesQuery,
    instanceId,
    onTabChange: setActiveTab,
    readiness,
    schemaName,
    tabCounts,
    view,
    viewName,
  };

  if (!view.isPopulated) {
    return <MaterializedViewSurface {...surfaceProps} grid={null} />;
  }

  return (
    <AuthorizedTableGrid
      active={activeTab === "data"}
      allowSqlExport={false}
      key={view.name}
      name={view.name}
    >
      {({ grid }) => <MaterializedViewSurface {...surfaceProps} grid={grid} />}
    </AuthorizedTableGrid>
  );
};

export { MaterializedViewDetail };
