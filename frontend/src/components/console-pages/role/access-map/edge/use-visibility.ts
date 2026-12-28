"use client";

import { useState } from "react";
import type { RolesAccessMapEdgeTone } from "@/components/console-pages/role/access-map/edge-records";

const DENSE_MAP_NODE_THRESHOLD = 20;

const DEFAULT_EDGE_VISIBILITY = {
  default: true,
  direct: true,
  member: true,
  owner: true,
  public: true,
} satisfies Record<RolesAccessMapEdgeTone, boolean>;

const DENSE_EDGE_VISIBILITY = {
  default: true,
  direct: false,
  member: false,
  owner: false,
  public: true,
} satisfies Record<RolesAccessMapEdgeTone, boolean>;

const useAdaptiveEdgeVisibility = ({
  isLoading,
  nodeCount,
}: {
  isLoading: boolean;
  nodeCount: number;
}) => {
  const adaptiveVisibility =
    nodeCount >= DENSE_MAP_NODE_THRESHOLD
      ? DENSE_EDGE_VISIBILITY
      : DEFAULT_EDGE_VISIBILITY;

  const [awaitingInitialLoad, setAwaitingInitialLoad] = useState(isLoading);

  const [edgeVisibility, setEdgeVisibility] =
    useState<Record<RolesAccessMapEdgeTone, boolean>>(adaptiveVisibility);

  if (awaitingInitialLoad && !isLoading) {
    setAwaitingInitialLoad(false);

    setEdgeVisibility(adaptiveVisibility);
  }

  const toggleEdgeTone = (tone: RolesAccessMapEdgeTone, visible: boolean) => {
    setAwaitingInitialLoad(false);

    setEdgeVisibility((current) => ({ ...current, [tone]: visible }));
  };

  return { edgeVisibility, toggleEdgeTone };
};

export { useAdaptiveEdgeVisibility };
