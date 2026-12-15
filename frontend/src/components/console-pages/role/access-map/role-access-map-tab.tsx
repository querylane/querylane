"use client";

import { useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  CircleExclamationPoint,
  GitBranch,
  KeyRound,
  LoaderCircle,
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
import type {
  AccessMapFacetVisibility,
  AccessMapVisibleFacet,
} from "@/components/console-pages/role/access-map/facet-visibility";
import {
  ACCESS_MAP_FACET_FILTERS,
  DEFAULT_ACCESS_MAP_FACET_VISIBILITY,
  filterAccessMapModel,
} from "@/components/console-pages/role/access-map/facet-visibility";
import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import { RolePartialAccessAlert } from "@/components/console-pages/role/detail/role-detail-shared";
import { Badge } from "@/components/ui/content/badge";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import {
  CardHeader,
  CardTitle,
} from "@/components/ui/querylane/content/card/heading";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/querylane/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/querylane/overlays/dialog/layout";
import { buildAccessMapModel } from "@/features/database-visualization/access-map-model";
import { useDatabaseVisualizationStore } from "@/features/database-visualization/database-visualization-store";
import type { VisualizationNavigation } from "@/features/database-visualization/graph-model";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { handleAsyncAction } from "@/lib/ui-action";

const FlowCanvas = lazy(async () => {
  const { FlowCanvas: Component } = await import(
    "@/features/database-visualization/flow-canvas"
  );

  return { default: Component };
});

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "An unknown error occurred.";

const AccessMapLoadingCard = () => (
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

const AccessMetric = ({
  count,
  icon: Icon,
  label,
  partial,
}: {
  count: number;
  icon: LucideIcon;
  label: string;
  partial?: boolean;
}) => (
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

const shouldShowPartialAccessAlert = (
  partialAccess: boolean,
  isMapExpanded: boolean
) => partialAccess && !isMapExpanded;

const RoleAccessMapTab = (props: RoleDetailViewProps) => {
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

  const setVisibleFacet = (facet: AccessMapVisibleFacet, visible: boolean) => {
    setVisibleFacets((current) => ({
      ...current,
      [facet]: visible,
    }));
  };

  const toggleDirection = () => {
    setDirection(direction === "LR" ? "TB" : "LR");
  };

  const loadFullRolesMap = () => {
    handleAsyncAction(async () => {
      await navigate({
        params: { instanceId: props.instanceId },
        search: { tab: "map" },
        to: "/instances/$instanceId/roles",
      });
    })();
  };

  const collapseMap = () => {
    setIsMapExpanded(false);
  };

  const expandMap = () => {
    setIsMapExpanded(true);
  };

  const canvasActions = (
    <AccessMapCanvasActions
      direction={direction}
      hiddenFacetCount={hiddenFacetCount}
      isExpanded={false}
      onCollapse={collapseMap}
      onExpand={expandMap}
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
      onCollapse={collapseMap}
      onExpand={expandMap}
      onLoadFullMap={loadFullRolesMap}
      onToggleDirection={toggleDirection}
      onToggleFacet={setVisibleFacet}
      visibleFacets={visibleFacets}
    />
  );

  const handleNavigate = (navigation: VisualizationNavigation) => {
    if (
      navigation.to === "role" &&
      typeof navigation.roleId === "string" &&
      navigation.roleId.length > 0
    ) {
      const { roleId } = navigation;

      handleAsyncAction(async () => {
        await navigate({
          params: { instanceId: props.instanceId, roleId },
          search: { tab: "access-map" },
          to: "/instances/$instanceId/roles/$roleId",
        });
      })();

      return;
    }

    if (
      navigation.to === "explorer" &&
      typeof props.effectiveDbId === "string" &&
      props.effectiveDbId.length > 0
    ) {
      const databaseId = props.effectiveDbId;

      handleAsyncAction(async () => {
        await navigate({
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
        });
      })();
    }
  };

  const loading =
    props.grantsPending ||
    Object.values(props.facetStates).some((state) => state === "loading");

  const grantsFailed = Boolean(props.grantsError);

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

      {grantsFailed ? (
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
};

export { RoleAccessMapTab };
