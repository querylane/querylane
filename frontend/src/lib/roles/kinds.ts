import type { Role } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { isPredefinedRoleName } from "./predefined";

export type RoleKind = "super" | "repl" | "group" | "login" | "builtin";

export const ROLE_KIND_LABEL: Record<RoleKind, string> = {
  builtin: "Built-in role",
  group: "Group",
  login: "User",
  repl: "Replicator",
  super: "Superuser",
};

export const ROLE_KIND_TOOLTIP: Record<RoleKind, string> = {
  builtin:
    "Predefined PostgreSQL role (pg_*) — ships in the cluster and grants implicit privileges to its members.",
  group:
    "Cannot log in — bundles privileges that member roles inherit (rolcanlogin = false).",
  login: "Can connect to the database (rolcanlogin).",
  repl: "Has REPLICATION — used for streaming or logical replication (rolreplication).",
  super: "Has SUPERUSER — bypasses every permission check (rolsuper).",
};

export const deriveRoleKind = (role: Role) => {
  if (role.isSystemRole || isPredefinedRoleName(role.roleName)) {
    return "builtin";
  }

  const { attributes } = role;

  if (attributes?.isSuperuser === true) {
    return "super";
  }

  if (attributes?.canReplicate === true && attributes.canLogin) {
    return "repl";
  }

  if (!(attributes?.canLogin === true)) {
    return "group";
  }

  return "login";
};
