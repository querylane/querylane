"use client";

import { cn } from "cn";
import { edgePath } from "@/components/console-pages/role/access-map/canvas-layout";
import { edgeToneClass } from "@/components/console-pages/role/access-map/edge/appearance";
import type { RolesAccessMapEdge } from "@/components/console-pages/role/access-map/edge-records";

const EDGE_ACTIVE_WIDTH = 2;

const EDGE_DEFAULT_WIDTH = 1.5;

const edgeIsActive = ({
  edge,
  selectedNodeId,
}: {
  edge: RolesAccessMapEdge;
  selectedNodeId: string | null;
}) =>
  selectedNodeId !== null &&
  (edge.source === selectedNodeId || edge.target === selectedNodeId);

const AccessMapEdgePath = ({
  edge,
  objectIndexById,
  roleIndexById,
  selectedNodeId,
}: {
  edge: RolesAccessMapEdge;
  objectIndexById: Map<string, number>;
  roleIndexById: Map<string, number>;
  selectedNodeId: string | null;
}) => {
  const roleIndex = roleIndexById.get(edge.source);

  if (roleIndex === undefined) {
    return null;
  }

  const targetRoleIndex = roleIndexById.get(edge.target) ?? null;
  const objectIndex = objectIndexById.get(edge.target) ?? null;

  if (targetRoleIndex === null && objectIndex === null) {
    return null;
  }

  const active = edgeIsActive({ edge, selectedNodeId });

  return (
    <path
      className={cn(
        "transition-opacity",
        edgeToneClass(edge.tone),
        active ? "opacity-100" : "opacity-15"
      )}
      d={edgePath({ objectIndex, roleIndex, targetRoleIndex })}
      fill="none"
      strokeWidth={active ? EDGE_ACTIVE_WIDTH : EDGE_DEFAULT_WIDTH}
    />
  );
};

export { AccessMapEdgePath };
