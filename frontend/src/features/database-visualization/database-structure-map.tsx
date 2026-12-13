"use client";

import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Dialog,
  DialogContent,
} from "@/components/querylane-ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/querylane-ui/overlays/dialog/layout";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import { useDatabaseVisualizationStore } from "./database-visualization-store";
import type { VisualizationNavigation } from "./graph-model";
import { DatabaseMapCanvas } from "./structure/canvas";
import { DatabaseMapCanvasActions } from "./structure/canvas-actions";
import {
  type DatabaseStructureMapTargetResource,
  databaseMapTargetNodeId,
  focusedMapResources,
} from "./structure/focus";
import { StructureMapOverview } from "./structure/overview";
import {
  ALL_DATABASE_MAP_NODE_VISIBILITY,
  DATABASE_MAP_NODE_FILTERS,
  type DatabaseMapNodeVisibility,
  type DatabaseMapVisibleNodeKind,
  DEFAULT_DATABASE_MAP_NODE_VISIBILITY,
  filterStructureMapModel,
} from "./structure/visibility";
import { useStructureMapData } from "./structure-map-data";
import { buildStructureMapModel } from "./structure-map-model";

interface DatabaseStructureMapProps {
  activeSchemaName?: string | undefined;
  databaseId: string;
  databaseLabel: string;
  instanceId: string;
  onOpenResource?: (() => void) | undefined;
  targetResource?: DatabaseStructureMapTargetResource | undefined;
}

function DatabaseStructureMap({
  activeSchemaName,
  databaseId,
  databaseLabel,
  instanceId,
  onOpenResource,
  targetResource,
}: DatabaseStructureMapProps) {
  const navigate = useNavigate({
    from: "/instances/$instanceId/databases/$databaseId/explorer",
  });

  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const [resourceFocusDisabledForTarget, setResourceFocusDisabledForTarget] =
    useState<string | null>(null);

  const [visibleNodeKinds, setVisibleNodeKinds] =
    useState<DatabaseMapNodeVisibility>(DEFAULT_DATABASE_MAP_NODE_VISIBILITY);

  const {
    detailScope,
    direction,
    databaseSelectedNodeId,
    setDetailScope,
    setDirection,
    setDatabaseSelectedNodeId,
  } = useDatabaseVisualizationStore(
    useShallow((state) => ({
      databaseSelectedNodeId: state.databaseSelectedNodeId,
      detailScope: state.detailScope,
      direction: state.direction,
      setDatabaseSelectedNodeId: state.setDatabaseSelectedNodeId,
      setDetailScope: state.setDetailScope,
      setDirection: state.setDirection,
    }))
  );

  const targetNodeId = databaseMapTargetNodeId(targetResource);

  const hasTargetResourceFocus = Boolean(
    targetResource?.category && targetResource.name
  );

  const isResourceFocusEnabled =
    hasTargetResourceFocus &&
    isNonEmptyString(targetNodeId) &&
    resourceFocusDisabledForTarget !== targetNodeId;

  const effectiveDetailScope = isResourceFocusEnabled
    ? "selected-schema"
    : detailScope;

  const selectedNodeId =
    isResourceFocusEnabled &&
    typeof targetNodeId === "string" &&
    targetNodeId.length > 0
      ? targetNodeId
      : databaseSelectedNodeId;

  const data = useStructureMapData({
    activeSchemaName,
    databaseId,
    detailScope: effectiveDetailScope,
    instanceId,
  });

  const {
    focusedResourceLabel,
    tables: mapTables,
    views: mapViews,
  } = focusedMapResources({
    detailScope: effectiveDetailScope,
    isResourceFocusEnabled,
    tables: data.tables,
    targetResource,
    views: data.views,
  });

  const model = buildStructureMapModel({
    databaseName: databaseLabel,
    schemas: data.schemas,
    tables: mapTables,
    views: mapViews,
  });

  const visibleModel = filterStructureMapModel({
    edges: model.edges,
    nodes: model.nodes,
    visibleNodeKinds,
  });

  const hiddenNodeKindCount = DATABASE_MAP_NODE_FILTERS.filter(
    (filter) => !visibleNodeKinds[filter.kind]
  ).length;

  const canvasActions = (
    <DatabaseMapCanvasActions
      direction={direction}
      hiddenNodeKindCount={hiddenNodeKindCount}
      isExpanded={false}
      isFullMapActive={effectiveDetailScope === "all"}
      isSelectedSchemaActive={
        effectiveDetailScope === "selected-schema" && !isResourceFocusEnabled
      }
      onCollapse={() => {
        setIsMapExpanded(false);
      }}
      onExpand={() => {
        setIsMapExpanded(true);
      }}
      onShowAllNodeKinds={showAllNodeKinds}
      onShowCurrentSchema={showCurrentSchema}
      onShowFullMap={showFullMap}
      onToggleDirection={() => {
        setDirection(direction === "LR" ? "TB" : "LR");
      }}
      onToggleNodeKind={setVisibleNodeKind}
      visibleNodeKinds={visibleNodeKinds}
    />
  );

  const expandedCanvasActions = (
    <DatabaseMapCanvasActions
      direction={direction}
      hiddenNodeKindCount={hiddenNodeKindCount}
      isExpanded={true}
      isFullMapActive={effectiveDetailScope === "all"}
      isSelectedSchemaActive={
        effectiveDetailScope === "selected-schema" && !isResourceFocusEnabled
      }
      onCollapse={() => {
        setIsMapExpanded(false);
      }}
      onExpand={() => {
        setIsMapExpanded(true);
      }}
      onShowAllNodeKinds={showAllNodeKinds}
      onShowCurrentSchema={showCurrentSchema}
      onShowFullMap={showFullMap}
      onToggleDirection={() => {
        setDirection(direction === "LR" ? "TB" : "LR");
      }}
      onToggleNodeKind={setVisibleNodeKind}
      visibleNodeKinds={visibleNodeKinds}
    />
  );

  function setVisibleNodeKind(
    kind: DatabaseMapVisibleNodeKind,
    visible: boolean
  ) {
    setVisibleNodeKinds((current) => ({
      ...current,
      [kind]: visible,
    }));
  }

  function showAllNodeKinds() {
    setVisibleNodeKinds(ALL_DATABASE_MAP_NODE_VISIBILITY);
  }

  function showCurrentSchema() {
    setResourceFocusDisabledForTarget(targetNodeId);

    setDetailScope("selected-schema");
  }

  function showFullMap() {
    setResourceFocusDisabledForTarget(targetNodeId);

    setDetailScope("all");
  }

  function handleNavigate(navigation: VisualizationNavigation) {
    if (navigation.to !== "explorer") {
      return;
    }

    onOpenResource?.();

    handleAsyncAction(() =>
      navigate({
        params: { databaseId, instanceId },
        search: (previous) => ({
          ...previous,
          category: navigation.category,
          filter: undefined,
          name: navigation.name,
          schema: navigation.schema,
          sort: undefined,
          tab: undefined,
        }),
        to: "/instances/$instanceId/databases/$databaseId/explorer",
      })
    )();
  }

  return (
    <div className="flex flex-col gap-4">
      <StructureMapOverview
        databaseLabel={databaseLabel}
        error={data.error}
        focusedResourceLabel={focusedResourceLabel}
        summary={model.summary}
        truncatedReason={data.truncatedReason}
      />

      <DatabaseMapCanvas
        actionPanel={canvasActions}
        direction={direction}
        edges={visibleModel.edges}
        isLoading={data.isLoading}
        nodes={visibleModel.nodes}
        onNavigate={handleNavigate}
        onSelectNode={setDatabaseSelectedNodeId}
        selectedNodeId={selectedNodeId}
      />

      <Dialog onOpenChange={setIsMapExpanded} open={isMapExpanded}>
        <DialogContent
          className="!flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] !max-w-[calc(100vw-1rem)] flex-col overflow-hidden sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:!max-w-[calc(100vw-2rem)]"
          presentation="canvas"
        >
          <DialogHeader className="shrink-0" presentation="closeable">
            <DialogTitle>Expanded database map</DialogTitle>
            <DialogDescription>
              Use the same schema scope, layout, and selected resource with more
              room for the visual canvas.
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <DatabaseMapCanvas
              actionPanel={expandedCanvasActions}
              className="h-full min-h-0"
              direction={direction}
              edges={visibleModel.edges}
              isLoading={data.isLoading}
              nodes={visibleModel.nodes}
              onNavigate={handleNavigate}
              onSelectNode={setDatabaseSelectedNodeId}
              selectedNodeId={selectedNodeId}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { DatabaseStructureMap };
