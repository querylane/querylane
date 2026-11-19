"use client";

import { useNavigate } from "@tanstack/react-router";
import {
  CircleExclamationPoint,
  Columns3,
  Eye,
  GitBranch,
  Layers,
  LoaderCircle,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from "lucide-react";
import { lazy, type ReactNode, Suspense, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { MapFacetFilters } from "@/components/map-facet-filters";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/querylane-ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/querylane-ui/popover";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  useDatabaseVisualizationStore,
  type VisualizationDetailScope,
  type VisualizationDirection,
} from "@/features/database-visualization/database-visualization-store";
import type {
  VisualizationEdge,
  VisualizationNavigation,
  VisualizationNode,
} from "@/features/database-visualization/graph-model";
import { useStructureMapData } from "@/features/database-visualization/structure-map-data";
import {
  buildStructureMapModel,
  type StructureMapTable,
  type StructureMapView,
} from "@/features/database-visualization/structure-map-model";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";

const FlowCanvas = lazy(async () => {
  const module = await import("@/features/database-visualization/flow-canvas");
  return { default: module.FlowCanvas };
});

interface DatabaseStructureMapProps {
  activeSchemaName?: string | undefined;
  databaseId: string;
  databaseLabel: string;
  instanceId: string;
  onOpenResource?: (() => void) | undefined;
  targetResource?: DatabaseStructureMapTargetResource | undefined;
}

type DatabaseMapVisibleNodeKind = Extract<
  VisualizationNode["kind"],
  | "column"
  | "constraint"
  | "index"
  | "key"
  | "policy"
  | "schema"
  | "table"
  | "trigger"
  | "view"
>;

type DatabaseMapNodeVisibility = Record<DatabaseMapVisibleNodeKind, boolean>;

const DATABASE_MAP_NODE_FILTERS = [
  {
    description: "Database namespaces",
    kind: "schema",
    label: "Schemas",
  },
  {
    description: "Relational tables",
    kind: "table",
    label: "Tables",
  },
  {
    description: "Standard and materialized views",
    kind: "view",
    label: "Views",
  },
  {
    description: "Table columns",
    kind: "column",
    label: "Columns",
  },
  {
    description: "Primary, unique, and foreign keys",
    kind: "key",
    label: "Keys",
  },
  {
    description: "Check and exclusion constraints",
    kind: "constraint",
    label: "Constraints",
  },
  {
    description: "Table indexes",
    kind: "index",
    label: "Indexes",
  },
  {
    description: "Row-level security policies",
    kind: "policy",
    label: "Policies",
  },
  {
    description: "Table triggers",
    kind: "trigger",
    label: "Triggers",
  },
] satisfies {
  description: string;
  kind: DatabaseMapVisibleNodeKind;
  label: string;
}[];

const DEFAULT_DATABASE_MAP_NODE_VISIBILITY = {
  column: false,
  constraint: true,
  index: false,
  key: false,
  policy: true,
  schema: true,
  table: false,
  trigger: true,
  view: false,
} satisfies DatabaseMapNodeVisibility;

const ALL_DATABASE_MAP_NODE_VISIBILITY = {
  column: true,
  constraint: true,
  index: true,
  key: true,
  policy: true,
  schema: true,
  table: true,
  trigger: true,
  view: true,
} satisfies DatabaseMapNodeVisibility;

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Layers;
  label: string;
  value: number;
}) {
  return (
    <Card>
      <CardContent className="flex items-center" presentation="canvas">
        <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </div>
        <div>
          <p className="text-xs tracking-wider text-muted-foreground uppercase">
            {label}
          </p>
          <p className="text-lg font-semibold tabular-nums">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "An unknown error occurred.";
}

function databaseMapTargetNodeId(
  targetResource: DatabaseStructureMapTargetResource | undefined
) {
  if (!targetResource) {
    return null;
  }
  if (
    targetResource.category === "tables" &&
    typeof targetResource.name === "string" &&
    targetResource.name.length > 0
  ) {
    return `table:${targetResource.schemaName}.${targetResource.name}`;
  }
  if (
    targetResource.category === "views" &&
    typeof targetResource.name === "string" &&
    targetResource.name.length > 0
  ) {
    return `view:${targetResource.schemaName}.${targetResource.name}`;
  }
  return `schema:${targetResource.schemaName}`;
}

function DatabaseMapLoadingCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center" presentation="section">
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />{" "}
          Loading database map
        </CardTitle>
      </CardHeader>
      <CardContent presentation="description">
        Collecting catalog metadata in the browser.
      </CardContent>
    </Card>
  );
}

function DatabaseMapCanvas({
  actionPanel,
  className,
  direction,
  edges,
  isLoading,
  nodes,
  onNavigate,
  onSelectNode,
  selectedNodeId,
}: {
  actionPanel?: ReactNode | undefined;
  className?: string | undefined;
  direction: VisualizationDirection;
  edges: VisualizationEdge[];
  isLoading: boolean;
  nodes: VisualizationNode[];
  onNavigate: (navigation: VisualizationNavigation) => void;
  onSelectNode: (nodeId: string) => void;
  selectedNodeId: string | null | undefined;
}) {
  return isLoading && nodes.length <= 1 ? (
    <DatabaseMapLoadingCard />
  ) : (
    <Suspense fallback={<DatabaseMapLoadingCard />}>
      <FlowCanvas
        actionPanel={actionPanel}
        className={className}
        density="compact"
        direction={direction}
        edges={edges}
        nodes={nodes}
        onNavigate={onNavigate}
        onSelectNode={onSelectNode}
        selectedNodeId={selectedNodeId}
      />
    </Suspense>
  );
}

function DatabaseMapCanvasActions({
  direction,
  hiddenNodeKindCount,
  isExpanded,
  isFullMapActive,
  isSelectedSchemaActive,
  onCollapse,
  onExpand,
  onShowCurrentSchema,
  onShowFullMap,
  onShowAllNodeKinds,
  onToggleDirection,
  onToggleNodeKind,
  visibleNodeKinds,
}: {
  direction: VisualizationDirection;
  hiddenNodeKindCount: number;
  isExpanded: boolean;
  isFullMapActive: boolean;
  isSelectedSchemaActive: boolean;
  onCollapse: () => void;
  onExpand: () => void;
  onShowCurrentSchema: () => void;
  onShowFullMap: () => void;
  onShowAllNodeKinds: () => void;
  onToggleDirection: () => void;
  onToggleNodeKind: (
    kind: DatabaseMapVisibleNodeKind,
    visible: boolean
  ) => void;
  visibleNodeKinds: DatabaseMapNodeVisibility;
}) {
  return (
    <div className="flex max-w-[min(82vw,720px)] flex-wrap gap-2">
      <Button
        onClick={onToggleDirection}
        size="sm"
        type="button"
        variant="outline"
      >
        Switch to {direction === "LR" ? "vertical" : "horizontal"}
      </Button>
      <div
        className="inline-flex items-center gap-0.5 rounded-md bg-muted/40 p-0.5"
        data-querylane-slot="button-group"
      >
        <Button
          aria-pressed={isSelectedSchemaActive}
          onClick={onShowCurrentSchema}
          size="sm"
          type="button"
          variant={isSelectedSchemaActive ? "secondary" : "ghost"}
        >
          Current schema
        </Button>
        <Button
          aria-pressed={isFullMapActive}
          onClick={onShowFullMap}
          size="sm"
          type="button"
          variant={isFullMapActive ? "secondary" : "ghost"}
        >
          Full map
        </Button>
      </div>
      <Popover>
        <PopoverTrigger
          render={
            <Button size="sm" type="button" variant="outline">
              <SlidersHorizontal className="size-3.5" />
              Resource filters
              {hiddenNodeKindCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="rounded-full bg-muted px-1.5 font-mono text-(length:--text-micro) text-muted-foreground"
                >
                  {hiddenNodeKindCount}
                </span>
              ) : null}
            </Button>
          }
        />
        <PopoverContent
          align="end"
          className="w-80 max-w-[calc(100vw-2rem)]"
          presentation="compact"
        >
          <PopoverHeader>
            <PopoverTitle>Resource filters</PopoverTitle>
            <PopoverDescription>
              Add or remove database resource types from this map.
            </PopoverDescription>
          </PopoverHeader>
          <MapFacetFilters
            filters={DATABASE_MAP_NODE_FILTERS}
            idPrefix="database-map-filter"
            onToggle={onToggleNodeKind}
            visibility={visibleNodeKinds}
          />
          <Button
            disabled={hiddenNodeKindCount === 0}
            onClick={onShowAllNodeKinds}
            size="sm"
            type="button"
            variant="outline"
          >
            Show all resources
          </Button>
        </PopoverContent>
      </Popover>
      <Button
        aria-label={
          isExpanded ? "Collapse database map" : "Expand database map"
        }
        onClick={isExpanded ? onCollapse : onExpand}
        size="sm"
        type="button"
        variant="outline"
      >
        {isExpanded ? (
          <>
            <Minimize2 className="size-3.5" />
            Collapse
          </>
        ) : (
          <>
            <Maximize2 className="size-3.5" />
            Expand
          </>
        )}
      </Button>
    </div>
  );
}

function isDatabaseMapVisibleNodeKind(
  kind: VisualizationNode["kind"]
): kind is DatabaseMapVisibleNodeKind {
  return DATABASE_MAP_NODE_FILTERS.some((filter) => filter.kind === kind);
}

function isDatabaseMapNodeVisible(
  node: VisualizationNode,
  visibleNodeKinds: DatabaseMapNodeVisibility
) {
  if (!isDatabaseMapVisibleNodeKind(node.kind)) {
    return true;
  }
  return visibleNodeKinds[node.kind];
}

function filterStructureMapModel({
  edges,
  nodes,
  visibleNodeKinds,
}: {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  visibleNodeKinds: DatabaseMapNodeVisibility;
}) {
  const visibleNodes = nodes.filter((node) =>
    isDatabaseMapNodeVisible(node, visibleNodeKinds)
  );
  const visibleNodeIds = new Set(visibleNodes.map((node) => node.id));
  return {
    edges: edges.filter(
      (edge) =>
        visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
    ),
    nodes: visibleNodes,
  } satisfies { edges: VisualizationEdge[]; nodes: VisualizationNode[] };
}

function focusedMapResources({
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
}) {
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
      <header className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Database map
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {isNonEmptyString(focusedResourceLabel)
              ? `Focused on ${focusedResourceLabel}. Load the full map to see every schema object for ${databaseLabel}.`
              : `Visualizes schemas, tables, columns, keys, indexes, triggers, policies, and foreign key relationships for ${databaseLabel}.`}
          </p>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={Layers}
          label="Schemas"
          value={model.summary.schemaCount}
        />
        <StatCard
          icon={Columns3}
          label="Tables"
          value={model.summary.tableCount}
        />
        <StatCard icon={Eye} label="Views" value={model.summary.viewCount} />
        <StatCard
          icon={GitBranch}
          label="Foreign keys"
          value={model.summary.foreignKeyCount}
        />
        <StatCard
          icon={CircleExclamationPoint}
          label="Policies"
          value={model.summary.policyCount}
        />
      </div>

      {Boolean(data.error) ? (
        <Alert variant="destructive">
          <CircleExclamationPoint className="size-4" />
          <AlertTitle>Map data failed to load</AlertTitle>
          <AlertDescription>{errorMessage(data.error)}</AlertDescription>
        </Alert>
      ) : null}
      {isNonEmptyString(data.truncatedReason) ? (
        <Alert>
          <CircleExclamationPoint className="size-4" />
          <AlertTitle>Partial map</AlertTitle>
          <AlertDescription>{data.truncatedReason}</AlertDescription>
        </Alert>
      ) : null}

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

export interface DatabaseStructureMapTargetResource {
  category?: "tables" | "views" | undefined;
  name?: string | undefined;
  schemaName: string;
}

export { DatabaseStructureMap };
