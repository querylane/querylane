import type { RolesAccessMapEdge } from "@/components/console-pages/role/access-map/edge-records";
import {
  addDefaultPrivilegeEdges,
  addGrantEdges,
  addOwnedObjectEdges,
  roleNodeIdForAccess,
} from "@/components/console-pages/role/access-map/map-edges";
import { addMembershipEdges } from "@/components/console-pages/role/access-map/membership-edges";
import type { RolesAccessMapObjectNode } from "@/components/console-pages/role/access-map/object-nodes";
import type { RolesAccessMapRoleNode } from "@/components/console-pages/role/access-map/role-nodes";
import {
  buildVisibleRoleNodes,
  PUBLIC_ROLE_NODE,
  sortRoles,
} from "@/components/console-pages/role/access-map/role-nodes";
import type { RoleMapKindVisibility } from "@/components/console-pages/role/access-map/role-visibility";
import {
  normalizeSearch,
  roleMatchesSearch,
} from "@/components/console-pages/role/access-map/role-visibility";
import type {
  PublicAccessMapResource,
  RoleAccessMapResource,
} from "@/hooks/api/role/access-map";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

interface RolesAccessMapModel {
  edges: RolesAccessMapEdge[];
  objects: RolesAccessMapObjectNode[];
  roles: RolesAccessMapRoleNode[];
}

interface BuildRolesAccessMapModelInput {
  publicAccess: PublicAccessMapResource[];
  roleAccess: RoleAccessMapResource[];
  roles: Role[];
  search?: string | undefined;
  visibleKinds: RoleMapKindVisibility;
}

const buildRolesAccessMapModel = ({
  publicAccess,
  roleAccess,
  roles,
  search,
  visibleKinds,
}: BuildRolesAccessMapModelInput) => {
  const normalizedSearch = normalizeSearch(search);

  const visibleRoles = buildVisibleRoleNodes({
    roles,
    search: normalizedSearch,
    visibleKinds,
  });

  const roleNodeIds = new Set(visibleRoles.map((node) => node.id));
  const objectsById = new Map<string, RolesAccessMapObjectNode>();
  const edgesById = new Map<string, RolesAccessMapEdge>();
  const includePublicAccess = roleMatchesSearch("PUBLIC", normalizedSearch);

  addMembershipEdges({ edgesById, roleNodeIds, roles });

  for (const access of roleAccess) {
    const roleNodeId = roleNodeIdForAccess(access);

    if (!roleNodeIds.has(roleNodeId)) {
      continue;
    }

    addOwnedObjectEdges({ access, edgesById, objectsById, roleNodeId });

    addGrantEdges({
      databaseId: access.databaseId,
      databaseName: access.databaseName,
      edgesById,
      grants: access.grants,
      objectsById,
      source: roleNodeId,
      tone: "direct",
    });

    addDefaultPrivilegeEdges({ access, edgesById, objectsById, roleNodeIds });
  }

  if (includePublicAccess) {
    for (const access of publicAccess) {
      addGrantEdges({
        databaseId: access.databaseId,
        databaseName: access.databaseName,
        edgesById,
        grants: access.grants,
        objectsById,
        source: PUBLIC_ROLE_NODE.id,
        tone: "public",
      });
    }
  }

  const edges = [...edgesById.values()];

  const rolesWithPublic =
    includePublicAccess &&
    edges.some((edge) => edge.source === PUBLIC_ROLE_NODE.id)
      ? [...visibleRoles, PUBLIC_ROLE_NODE].toSorted(sortRoles)
      : visibleRoles;

  const objects = [...objectsById.values()];

  return {
    edges,
    objects,
    roles: rolesWithPublic,
  } satisfies RolesAccessMapModel;
};

export type { RolesAccessMapModel };

export { buildRolesAccessMapModel };
