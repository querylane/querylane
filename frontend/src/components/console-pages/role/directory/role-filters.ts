import type { RoleMapKindVisibility } from "@/components/console-pages/role/access-map/role-visibility";
import type { InstanceRolesSearch } from "@/lib/instance/roles-search";
import {
  isInstanceRolesTab,
  isInstanceRolesType,
} from "@/lib/instance/roles-search";
import type { RoleKind } from "@/lib/roles/kinds";
import { deriveRoleKind } from "@/lib/roles/kinds";
import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";

type KindFilter = "all" | RoleKind;

const normalizeRolesNavigateSearch = (previous: {
  q?: unknown;
  tab?: unknown;
  type?: unknown;
}) => {
  const q = typeof previous.q === "string" ? previous.q : undefined;
  const tab = typeof previous.tab === "string" ? previous.tab : undefined;
  const type = typeof previous.type === "string" ? previous.type : undefined;

  return {
    q,
    tab: isInstanceRolesTab(tab) ? tab : undefined,
    type: isInstanceRolesType(type) ? type : undefined,
  } satisfies InstanceRolesSearch;
};

const DEFAULT_ROLE_MAP_KIND_VISIBILITY = {
  builtin: false,
  group: true,
  login: true,
  repl: true,
  super: true,
} satisfies RoleMapKindVisibility;

const ROLE_TYPE_FILTERS: {
  id: RoleKind;
  label: string;
}[] = [
  { id: "login", label: "Users" },
  { id: "super", label: "Superusers" },
  { id: "group", label: "Groups" },
  { id: "repl", label: "Replicators" },
  { id: "builtin", label: "Built-in" },
];

const roleMapVisibilityForType = (
  type: RoleKind | undefined,
  showBuiltInRoles: boolean
) => {
  if (type === undefined) {
    return {
      ...DEFAULT_ROLE_MAP_KIND_VISIBILITY,
      builtin: showBuiltInRoles,
    };
  }

  return {
    builtin: type === "builtin",
    group: type === "group",
    login: type === "login",
    repl: type === "repl",
    super: type === "super",
  } satisfies RoleMapKindVisibility;
};

const roleMatchesTableFilters = (
  role: Role,
  query: string,
  type: RoleKind | undefined
) => {
  const normalizedQuery = query.trim().toLowerCase();

  return (
    (!normalizedQuery ||
      role.roleName.toLowerCase().includes(normalizedQuery)) &&
    (type === undefined || deriveRoleKind(role) === type)
  );
};

export type { KindFilter };

export {
  normalizeRolesNavigateSearch,
  ROLE_TYPE_FILTERS,
  roleMapVisibilityForType,
  roleMatchesTableFilters,
};
