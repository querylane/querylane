import type { RolesAccessMapEdge } from "@/components/console-pages/role/access-map/edge-records";
import { mergeEdge } from "@/components/console-pages/role/access-map/edge-records";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { roleIdOf } from "@/lib/roles/members";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

const membershipTargetRoleId = (role: Role["memberOf"][number]) =>
  role.role ? parseResourceLeafId(role.role) : role.roleName;

const addMembershipEdgesForRole = ({
  edgesById,
  role,
  roleNodeIds,
}: {
  edgesById: Map<string, RolesAccessMapEdge>;
  role: Role;
  roleNodeIds: Set<string>;
}) => {
  const source = `role:${roleIdOf(role)}`;

  if (!roleNodeIds.has(source)) {
    return;
  }

  for (const membership of role.memberOf) {
    const targetRoleId = membershipTargetRoleId(membership);

    if (!targetRoleId) {
      continue;
    }

    const target = `role:${targetRoleId}`;

    if (!roleNodeIds.has(target)) {
      continue;
    }

    mergeEdge({
      edgesById,
      privilege: "member of",
      source,
      target,
      tone: "member",
    });
  }
};

const addMembershipEdges = ({
  edgesById,
  roleNodeIds,
  roles,
}: {
  edgesById: Map<string, RolesAccessMapEdge>;
  roleNodeIds: Set<string>;
  roles: Role[];
}) => {
  for (const role of roles) {
    addMembershipEdgesForRole({ edgesById, role, roleNodeIds });
  }
};

export { addMembershipEdges };
