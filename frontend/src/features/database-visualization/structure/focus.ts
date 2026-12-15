import type { VisualizationDetailScope } from "../database-visualization-store";
import { schemaNodeId, tableNodeId, viewNodeId } from "./node-ids";
import type { StructureMapTable, StructureMapView } from "./resources";

interface DatabaseStructureMapTargetResource {
  category?: "tables" | "views" | undefined;
  name?: string | undefined;
  schemaName: string;
}

const databaseMapTargetNodeId = (
  targetResource: DatabaseStructureMapTargetResource | undefined
) => {
  if (!targetResource) {
    return null;
  }

  if (
    targetResource.category === "tables" &&
    typeof targetResource.name === "string" &&
    targetResource.name.length > 0
  ) {
    return tableNodeId(targetResource.schemaName, targetResource.name);
  }

  if (
    targetResource.category === "views" &&
    typeof targetResource.name === "string" &&
    targetResource.name.length > 0
  ) {
    return viewNodeId(targetResource.schemaName, targetResource.name);
  }

  return schemaNodeId(targetResource.schemaName);
};

const focusedMapResources = ({
  detailScope,
  isResourceFocusEnabled,
  tables,
  targetResource,
  views,
}: {
  detailScope: VisualizationDetailScope;
  isResourceFocusEnabled: boolean;
  tables: StructureMapTable[];
  targetResource: DatabaseStructureMapTargetResource | undefined;
  views: StructureMapView[];
}) => {
  if (
    !(
      isResourceFocusEnabled &&
      detailScope === "selected-schema" &&
      targetResource?.category &&
      typeof targetResource.name === "string" &&
      targetResource.name.length > 0
    )
  ) {
    return { focusedResourceLabel: null, tables, views } satisfies {
      focusedResourceLabel: string | null;
      tables: StructureMapTable[];
      views: StructureMapView[];
    };
  }

  if (targetResource.category === "tables") {
    return {
      focusedResourceLabel: `table ${targetResource.name}`,
      tables: tables.filter(
        (table) =>
          table.schemaName === targetResource.schemaName &&
          table.tableName === targetResource.name
      ),
      views: [],
    } satisfies {
      focusedResourceLabel: string | null;
      tables: StructureMapTable[];
      views: StructureMapView[];
    };
  }

  return {
    focusedResourceLabel: `view ${targetResource.name}`,
    tables,
    views: views.filter(
      (view) =>
        view.schemaName === targetResource.schemaName &&
        view.viewName === targetResource.name
    ),
  } satisfies {
    focusedResourceLabel: string | null;
    tables: StructureMapTable[];
    views: StructureMapView[];
  };
};

export type { DatabaseStructureMapTargetResource };

export { databaseMapTargetNodeId, focusedMapResources };
