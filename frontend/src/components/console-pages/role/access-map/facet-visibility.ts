"use client";

import type {
  VisualizationEdge,
  VisualizationNode,
} from "@/features/database-visualization/graph-model";

type AccessMapVisibleFacet =
  | "defaultPrivileges"
  | "directGrants"
  | "members"
  | "ownedObjects"
  | "parents"
  | "publicGrants";

type AccessMapFacetVisibility = Record<AccessMapVisibleFacet, boolean>;

const ACCESS_MAP_FACET_FILTERS = [
  {
    description: "Roles this role inherits from",
    kind: "parents",
    label: "Parents",
  },
  {
    description: "Roles that inherit from this role",
    kind: "members",
    label: "Members",
  },
  {
    description: "Explicit object privileges",
    kind: "directGrants",
    label: "Direct grants",
  },
  {
    description: "Objects owned by this role",
    kind: "ownedObjects",
    label: "Owned objects",
  },
  {
    description: "Privileges granted to PUBLIC",
    kind: "publicGrants",
    label: "PUBLIC grants",
  },
  {
    description: "Privileges for future objects",
    kind: "defaultPrivileges",
    label: "Default privileges",
  },
] satisfies {
  description: string;
  kind: AccessMapVisibleFacet;
  label: string;
}[];

const DEFAULT_ACCESS_MAP_FACET_VISIBILITY = {
  defaultPrivileges: true,
  directGrants: true,
  members: true,
  ownedObjects: true,
  parents: true,
  publicGrants: true,
} satisfies AccessMapFacetVisibility;

const accessMapFacetForNode = (node: VisualizationNode) => {
  if (node.id.startsWith("parent:")) {
    return "parents";
  }

  if (node.id.startsWith("member:")) {
    return "members";
  }

  if (node.id.startsWith("object:")) {
    return "directGrants";
  }

  if (node.id.startsWith("owned:")) {
    return "ownedObjects";
  }

  if (node.id.startsWith("public:")) {
    return "publicGrants";
  }

  if (node.id.startsWith("defaults:")) {
    return "defaultPrivileges";
  }

  return null;
};

const filterAccessMapModel = ({
  edges,
  nodes,
  visibleFacets,
}: {
  edges: VisualizationEdge[];
  nodes: VisualizationNode[];
  visibleFacets: AccessMapFacetVisibility;
}) => {
  const visibleNodes = nodes.filter((node) => {
    const facet = accessMapFacetForNode(node);

    return facet === null || visibleFacets[facet];
  });

  const visibleNodeIds = new Set(visibleNodes.map((node) => node.id));

  return {
    edges: edges.filter(
      (edge) =>
        visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
    ),
    nodes: visibleNodes,
  } satisfies { edges: VisualizationEdge[]; nodes: VisualizationNode[] };
};

export type { AccessMapFacetVisibility, AccessMapVisibleFacet };

export {
  ACCESS_MAP_FACET_FILTERS,
  DEFAULT_ACCESS_MAP_FACET_VISIBILITY,
  filterAccessMapModel,
};
