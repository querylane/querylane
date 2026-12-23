"use client";

import { cn } from "cn";
import { Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import { useRef, useState } from "react";
import {
  CANVAS_WIDTH,
  canvasHeight,
  objectY,
  roleY,
} from "@/components/console-pages/role/access-map/canvas-layout";
import {
  EmptyObjects,
  ObjectNodeButton,
  RoleNodeButton,
} from "@/components/console-pages/role/access-map/canvas-nodes";
import { AccessFiltersPopover } from "@/components/console-pages/role/access-map/edge/filter-popover";
import { AccessMapEdgePath } from "@/components/console-pages/role/access-map/edge/rendering";
import { useAdaptiveEdgeVisibility } from "@/components/console-pages/role/access-map/edge/use-visibility";
import {
  OBJECT_X,
  ROLE_X,
} from "@/components/console-pages/role/access-map/node-columns";
import type { RolesAccessMapModel } from "@/components/console-pages/role/access-map/roles-access-map-model";
import { RolesAccessMapNotice } from "@/components/console-pages/role/access-map/roles-access-map-notice";
import { Button } from "@/components/ui/querylane/buttons/button";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/querylane/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/querylane/overlays/dialog/layout";

const DEFAULT_ZOOM = 1;

const MIN_ZOOM = 0.55;

const MAX_ZOOM = 1.6;

const ZOOM_STEP = 0.15;

const ZOOM_PERCENT_FACTOR = 100;

const RolesAccessMapCanvas = ({
  builtInRoleCount,
  failedRequestCount,
  isLoading,
  model,
  onShowBuiltInRolesChange,
  onSelectNode,
  partial,
  selectedNodeId,
  showBuiltInRoles,
}: {
  builtInRoleCount: number;
  failedRequestCount: number;
  isLoading: boolean;
  model: RolesAccessMapModel;
  onShowBuiltInRolesChange: (visible: boolean) => void;
  onSelectNode: (nodeId: string | null) => void;
  partial: boolean;
  selectedNodeId: string | null;
  showBuiltInRoles: boolean;
}) => {
  const nodeCount = model.roles.length + model.objects.length;
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [isExpanded, setIsExpanded] = useState(false);

  const { edgeVisibility, toggleEdgeTone } = useAdaptiveEdgeVisibility({
    isLoading,
    nodeCount,
  });

  const viewportRef = useRef<HTMLDivElement>(null);
  const height = canvasHeight(model);

  const roleIndexById = new Map(
    model.roles.map((node, index) => [node.id, index])
  );

  const objectIndexById = new Map(
    model.objects.map((node, index) => [node.id, index])
  );

  const visibleEdges = model.edges.filter((edge) => edgeVisibility[edge.tone]);

  const adjacentNodeIds = new Set(
    selectedNodeId === null
      ? []
      : visibleEdges.flatMap((edge) =>
          edge.source === selectedNodeId || edge.target === selectedNodeId
            ? [edge.source, edge.target]
            : []
        )
  );

  const zoomOut = () => {
    setZoom((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP));
  };

  const zoomIn = () => {
    setZoom((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP));
  };

  const fitZoom = () => {
    const viewportWidth = viewportRef.current?.clientWidth ?? 0;

    if (viewportWidth <= 0) {
      setZoom(DEFAULT_ZOOM);

      return;
    }

    const viewportHeight = viewportRef.current?.clientHeight ?? 0;

    const widthZoom = viewportWidth / CANVAS_WIDTH;
    const heightZoom = viewportHeight > 0 ? viewportHeight / height : MAX_ZOOM;

    setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, widthZoom, heightZoom)));
  };

  const selectNode = (nodeId: string) => {
    onSelectNode(selectedNodeId === nodeId ? null : nodeId);
  };

  const nodeIsDimmed = (nodeId: string) =>
    selectedNodeId !== null &&
    selectedNodeId !== nodeId &&
    !adjacentNodeIds.has(nodeId);

  const handleToggleMap = () => {
    setIsExpanded((current) => !current);
  };

  const mapSurface = (
    <div
      className={cn(
        "grid gap-3",
        isExpanded && "min-h-0 grid-rows-[auto_minmax(0,1fr)]"
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <AccessFiltersPopover
          builtInRoleCount={builtInRoleCount}
          edgeVisibility={edgeVisibility}
          onShowBuiltInRolesChange={onShowBuiltInRolesChange}
          onToggle={toggleEdgeTone}
          showBuiltInRoles={showBuiltInRoles}
        />
        <div className="flex-1" />
        <fieldset className="flex items-center rounded-lg border bg-background p-0.5 shadow-sm">
          <legend className="sr-only">Role access map zoom controls</legend>
          <Button
            aria-label="Zoom out"
            onClick={zoomOut}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <Minus className="size-4" />
          </Button>
          <span className="min-w-10 text-center font-mono text-xs text-muted-foreground tabular-nums">
            {Math.round(zoom * ZOOM_PERCENT_FACTOR)}%
          </span>
          <Button
            aria-label="Zoom in"
            onClick={zoomIn}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <Plus className="size-4" />
          </Button>
          <div className="mx-1 h-4 w-px bg-border" />
          <Button onClick={fitZoom} size="sm" type="button" variant="ghost">
            Fit
          </Button>
          <div className="mx-1 h-4 w-px bg-border" />
          <Button
            aria-label={
              isExpanded
                ? "Collapse role access map"
                : "Maximize role access map"
            }
            onClick={handleToggleMap}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            {isExpanded ? (
              <Minimize2 className="size-3.5" />
            ) : (
              <Maximize2 className="size-3.5" />
            )}
          </Button>
        </fieldset>
        <span className="text-xs text-muted-foreground">
          Click a node to highlight its access paths.
        </span>
      </div>
      <div
        className="overflow-auto rounded-2xl border bg-card shadow-xs"
        ref={viewportRef}
      >
        <div
          className="h-(--layout-height) w-(--layout-width) overflow-hidden"
          style={{
            "--layout-height": `${Math.round(height * zoom)}px`,
            "--layout-width": `${Math.round(CANVAS_WIDTH * zoom)}px`,
          }}
        >
          <div
            className="relative h-(--layout-height) w-(--layout-width) origin-top-left transform-(--layout-transform)"
            style={{
              "--layout-height": `${height}px`,
              "--layout-transform": `scale(${zoom})`,
              "--layout-width": `${CANVAS_WIDTH}px`,
            }}
          >
            <div
              className="absolute top-2 left-(--layout-left) font-semibold tracking-section text-(length:--text-micro-lg) text-muted-foreground uppercase"
              style={{ "--layout-left": `${ROLE_X}px` }}
            >
              Roles
            </div>
            <div
              className="absolute top-2 left-(--layout-left) font-semibold tracking-section text-(length:--text-micro-lg) text-muted-foreground uppercase"
              style={{ "--layout-left": `${OBJECT_X}px` }}
            >
              Objects
            </div>
            <svg
              aria-hidden="true"
              className="absolute inset-0 overflow-visible"
              height={height}
              viewBox={`0 0 ${CANVAS_WIDTH} ${height}`}
              width={CANVAS_WIDTH}
            >
              {visibleEdges.map((edge) => (
                <AccessMapEdgePath
                  edge={edge}
                  key={edge.id}
                  objectIndexById={objectIndexById}
                  roleIndexById={roleIndexById}
                  selectedNodeId={selectedNodeId}
                />
              ))}
            </svg>
            {model.roles.map((node, index) => (
              <RoleNodeButton
                dimmed={nodeIsDimmed(node.id)}
                key={node.id}
                node={node}
                onSelect={selectNode}
                selected={selectedNodeId === node.id}
                top={roleY(index)}
              />
            ))}
            {model.objects.length === 0 && !isLoading ? (
              <EmptyObjects incomplete={partial || failedRequestCount > 0} />
            ) : null}
            {model.objects.map((node, index) => (
              <ObjectNodeButton
                dimmed={nodeIsDimmed(node.id)}
                key={node.id}
                node={node}
                onSelect={selectNode}
                selected={selectedNodeId === node.id}
                top={objectY(index)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const collapsedMapSurface = isExpanded ? null : mapSurface;

  return (
    <section aria-label="Role access map" className="grid gap-3">
      {collapsedMapSurface}
      <Dialog onOpenChange={setIsExpanded} open={isExpanded}>
        <DialogContent
          className="flex! h-[calc(100dvh-2rem)] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)]! flex-col overflow-hidden"
          presentation="spacious-padded"
        >
          <DialogHeader>
            <DialogTitle>Expanded role access map</DialogTitle>
            <DialogDescription>
              Trace role membership and object access with more room.
            </DialogDescription>
          </DialogHeader>
          <RolesAccessMapNotice
            failedRequestCount={failedRequestCount}
            kind="failed"
          />
          <RolesAccessMapNotice kind="partial" visible={partial} />
          <div className="min-h-0 flex-1">{isExpanded ? mapSurface : null}</div>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export { RolesAccessMapCanvas };
