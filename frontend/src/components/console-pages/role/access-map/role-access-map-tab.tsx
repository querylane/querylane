"use client";

import { useNavigate } from "@tanstack/react-router";
import {
  CircleExclamationPoint,
  GitBranch,
  KeyRound,
  LoaderCircle,
  type LucideIcon,
  ShieldCheck,
} from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  defaultPrivilegeRows,
  directGrantRows,
  ownedObjectRows,
  publicGrantRows,
} from "@/components/console-pages/role/access-map/access-row-projections";
import { AccessMapCanvasActions } from "@/components/console-pages/role/access-map/facet-controls";
import {
  ACCESS_MAP_FACET_FILTERS,
  type AccessMapFacetVisibility,
  type AccessMapVisibleFacet,
  DEFAULT_ACCESS_MAP_FACET_VISIBILITY,
  filterAccessMapModel,
} from "@/components/console-pages/role/access-map/facet-visibility";
import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import { RolePartialAccessAlert } from "@/components/console-pages/role/detail/role-detail-shared";
import { Card, CardContent } from "@/components/querylane-ui/content/card/card";
import {
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/content/card/heading";
import {
  Dialog,
  DialogContent,
} from "@/components/querylane-ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/querylane-ui/overlays/dialog/layout";
import { Badge } from "@/components/ui/content/badge";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { buildAccessMapModel } from "@/features/database-visualization/access-map-model";
import { useDatabaseVisualizationStore } from "@/features/database-visualization/database-visualization-store";
import type { VisualizationNavigation } from "@/features/database-visualization/graph-model";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { handleAsyncAction } from "@/lib/ui-action";

const FlowCanvas = lazy(() =>
  import("@/features/database-visualization/flow-canvas").then((module) => ({
    default: module.FlowCanvas,
  }))
);

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "An unknown error occurred.";
}

function AccessMapLoadingCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center" presentation="section">
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />{" "}
          Loading access map
        </CardTitle>
      </CardHeader>
      <CardContent presentation="description">
        Preparing the role access canvas.
      </CardContent>
    </Card>
  );
}

function AccessMetric({
  count,
  icon: Icon,
  label,
  partial,
}: {
  count: number;
  icon: LucideIcon;
  label: string;
  partial?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center" presentation="canvas">
        <Icon className="size-5 text-primary" />
        <div>
          <p className="text-xs tracking-wider text-muted-foreground uppercase">
            {label}
          </p>
          <p className="flex items-baseline gap-2 text-lg font-semibold tabular-nums">
            {count}
            {partial === true ? (
              <span className="text-xs font-normal text-muted-foreground">
                Partial
              </span>
            ) : null}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function shouldShowPartialAccessAlert(
  partialAccess: boolean,
  isMapExpanded: boolean
) {
  return partialAccess && !isMapExpanded;
}

function RoleAccessMapTab(props: RoleDetailViewProps) {
  const navigate = useNavigate({
    from: "/instances/$instanceId/roles/$roleId",
  });

  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const [visibleFacets, setVisibleFacets] = useState<AccessMapFacetVisibility>(
    DEFAULT_ACCESS_MAP_FACET_VISIBILITY
  );

  const { direction, roleSelectedNodeId, setDirection, setRoleSelectedNodeId } =
    useDatabaseVisualizationStore(
      useShallow((state) => ({
        direction: state.direction,
        roleSelectedNodeId: state.roleSelectedNodeId,
        setDirection: state.setDirection,
        setRoleSelectedNodeId: state.setRoleSelectedNodeId,
      }))
    );

  const model = buildAccessMapModel({
    databaseName: props.effectiveDb?.name ?? props.effectiveDbId ?? "database",
    defaultPrivileges: defaultPrivilegeRows(props),
    directGrants: directGrantRows(props),
    members: props.memberRows.map((member) => ({
      roleId: member.roleId,
      roleName: member.roleName,
    })),
    ownedObjects: ownedObjectRows(props),
    parentRoles: props.belongsTo.map((parent) => ({
      roleId: parent.roleId,
      roleName: parent.roleName,
    })),
    publicGrants: publicGrantRows(props),
    role: {
      attributes: {
        bypassesRls: Boolean(props.attributes?.bypassesRls),
        canLogin: Boolean(props.attributes?.canLogin),
        isSuperuser: Boolean(props.attributes?.isSuperuser),
      },
      roleId: parseResourceLeafId(props.role.name) || props.role.roleName,
      roleName: props.role.roleName,
    },
  });

  const visibleModel = filterAccessMapModel({
    edges: model.edges,
    nodes: model.nodes,
    visibleFacets,
  });

  const hiddenFacetCount = ACCESS_MAP_FACET_FILTERS.filter(
    (filter) => !visibleFacets[filter.kind]
  ).length;

  const canvasActions = (
    <AccessMapCanvasActions
      direction={direction}
      hiddenFacetCount={hiddenFacetCount}
      isExpanded={false}
      onCollapse={() => {
        setIsMapExpanded(false);
      }}
      onExpand={() => {
        setIsMapExpanded(true);
      }}
      onLoadFullMap={loadFullRolesMap}
      onToggleDirection={toggleDirection}
      onToggleFacet={setVisibleFacet}
      visibleFacets={visibleFacets}
    />
  );

  const expandedCanvasActions = (
    <AccessMapCanvasActions
      direction={direction}
      hiddenFacetCount={hiddenFacetCount}
      isExpanded={true}
      onCollapse={() => {
        setIsMapExpanded(false);
      }}
      onExpand={() => {
        setIsMapExpanded(true);
      }}
      onLoadFullMap={loadFullRolesMap}
      onToggleDirection={toggleDirection}
      onToggleFacet={setVisibleFacet}
      visibleFacets={visibleFacets}
    />
  );

  function setVisibleFacet(facet: AccessMapVisibleFacet, visible: boolean) {
    setVisibleFacets((current) => ({
      ...current,
      [facet]: visible,
    }));
  }

  function toggleDirection() {
    setDirection(direction === "LR" ? "TB" : "LR");
  }

  function loadFullRolesMap() {
    handleAsyncAction(() =>
      navigate({
        params: { instanceId: props.instanceId },
        search: { tab: "map" },
        to: "/instances/$instanceId/roles",
      })
    )();
  }

  function handleNavigate(navigation: VisualizationNavigation) {
    if (
      navigation.to === "role" &&
      typeof navigation.roleId === "string" &&
      navigation.roleId.length > 0
    ) {
      const { roleId } = navigation;

      handleAsyncAction(() =>
        navigate({
          params: { instanceId: props.instanceId, roleId },
          search: { tab: "access-map" },
          to: "/instances/$instanceId/roles/$roleId",
        })
      )();

      return;
    }

    if (
      navigation.to === "explorer" &&
      typeof props.effectiveDbId === "string" &&
      props.effectiveDbId.length > 0
    ) {
      const databaseId = props.effectiveDbId;

      handleAsyncAction(() =>
        navigate({
          params: {
            databaseId,
            instanceId: props.instanceId,
          },
          search: {
            category: navigation.category,
            name: navigation.name,
            schema: navigation.schema,
          },
          to: "/instances/$instanceId/databases/$databaseId/explorer",
        })
      )();
    }
  }

  const loading =
    props.grantsPending ||
    Object.values(props.facetStates).some((state) => state === "loading");

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">Access map</h2>
            <Badge variant="secondary">
              {props.effectiveDb?.name ?? "No database"}
            </Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Shows role membership, direct grants, owned objects, PUBLIC access,
            and default privileges in one canvas.
          </p>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AccessMetric
          count={model.summary.parentRoleCount}
          icon={ShieldCheck}
          label="Parents"
        />
        <AccessMetric
          count={model.summary.directGrantCount}
          icon={KeyRound}
          label="Direct grants"
          partial={props.grantsPartial}
        />
        <AccessMetric
          count={model.summary.ownedObjectCount}
          icon={GitBranch}
          label="Owned objects"
          partial={props.ownedPartial}
        />
        <AccessMetric
          count={model.summary.publicGrantCount}
          icon={CircleExclamationPoint}
          label="PUBLIC grants"
          partial={props.publicGrantsPartial}
        />
      </div>

      {shouldShowPartialAccessAlert(props.partialAccess, isMapExpanded) ? (
        <RolePartialAccessAlert
          databaseName={props.effectiveDb?.name ?? "the selected database"}
        />
      ) : null}

      {Boolean(props.grantsError) ? (
        <Alert variant="destructive">
          <CircleExclamationPoint className="size-4" />
          <AlertTitle>Access data failed to load</AlertTitle>
          <AlertDescription>{errorMessage(props.grantsError)}</AlertDescription>
        </Alert>
      ) : null}
      {loading ? (
        <Alert>
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
          <AlertTitle>Loading access facets</AlertTitle>
          <AlertDescription>
            The map updates as grants and ownership data arrive.
          </AlertDescription>
        </Alert>
      ) : null}

      <Suspense fallback={<AccessMapLoadingCard />}>
        <FlowCanvas
          actionPanel={canvasActions}
          direction={direction}
          edges={visibleModel.edges}
          nodes={visibleModel.nodes}
          onNavigate={handleNavigate}
          onSelectNode={setRoleSelectedNodeId}
          selectedNodeId={roleSelectedNodeId}
        />
      </Suspense>
      <Dialog onOpenChange={setIsMapExpanded} open={isMapExpanded}>
        <DialogContent
          className="h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] grid-rows-[auto_minmax(0,1fr)] sm:max-w-[calc(100vw-2rem)]"
          presentation="compact"
        >
          <div className="grid gap-3">
            <DialogHeader>
              <DialogTitle>Expanded access map</DialogTitle>
              <DialogDescription>
                Explore role membership, ownership, direct grants, PUBLIC
                grants, and default privileges with more room.
              </DialogDescription>
            </DialogHeader>
            {props.partialAccess ? (
              <RolePartialAccessAlert
                databaseName={
                  props.effectiveDb?.name ?? "the selected database"
                }
              />
            ) : null}
          </div>
          <Suspense fallback={<AccessMapLoadingCard />}>
            <FlowCanvas
              actionPanel={expandedCanvasActions}
              className="min-h-0"
              direction={direction}
              edges={visibleModel.edges}
              nodes={visibleModel.nodes}
              onNavigate={handleNavigate}
              onSelectNode={setRoleSelectedNodeId}
              selectedNodeId={roleSelectedNodeId}
            />
          </Suspense>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { RoleAccessMapTab };
