import type { RoleMapKindVisibility } from "@/components/console-pages/role/access-map/role-visibility";
import { roleMatchesSearch } from "@/components/console-pages/role/access-map/role-visibility";
import { assertNever } from "@/lib/assert-never";
import type { RoleKind } from "@/lib/roles/kinds";
import { deriveRoleKind } from "@/lib/roles/kinds";
import { roleIdOf } from "@/lib/roles/members";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

interface RolesAccessMapRoleNode {
  id: string;
  kind: RoleKind | "public";
  roleId: string;
  subtitle: string;
  title: string;
}

const PUBLIC_ROLE_NODE: RolesAccessMapRoleNode = {
  id: "role:PUBLIC",
  kind: "public",
  roleId: "PUBLIC",
  subtitle: "pseudo-role",
  title: "PUBLIC",
};

const roleSubtitle = (kind: RoleKind) => {
  switch (kind) {
    case "builtin": {
      return "built-in";
    }
    case "group": {
      return "group";
    }
    case "login": {
      return "user";
    }
    case "repl": {
      return "replicator";
    }
    case "super": {
      return "superuser";
    }
    default: {
      return assertNever(kind);
    }
  }
};

const roleToNode = (role: Role, kind: RoleKind) => {
  const roleId = roleIdOf(role);

  return {
    id: `role:${roleId}`,
    kind,
    roleId,
    subtitle: roleSubtitle(kind),
    title: role.roleName,
  } satisfies RolesAccessMapRoleNode;
};

const sortRoles = (
  left: RolesAccessMapRoleNode,
  right: RolesAccessMapRoleNode
) => {
  const kindRank: Record<RolesAccessMapRoleNode["kind"], number> = {
    builtin: 5,
    group: 3,
    login: 1,
    public: 4,
    repl: 2,
    super: 0,
  };

  return kindRank[left.kind] - kindRank[right.kind];
};

const buildVisibleRoleNodes = ({
  roles,
  search,
  visibleKinds,
}: {
  roles: Role[];
  search: string;
  visibleKinds: RoleMapKindVisibility;
}) => {
  const nodes: RolesAccessMapRoleNode[] = [];

  for (const role of roles) {
    const kind = deriveRoleKind(role);

    if (!(visibleKinds[kind] && roleMatchesSearch(role.roleName, search))) {
      continue;
    }

    nodes.push(roleToNode(role, kind));
  }

  nodes.sort(sortRoles);

  return nodes;
};

export type { RolesAccessMapRoleNode };

export { buildVisibleRoleNodes, PUBLIC_ROLE_NODE, sortRoles };
