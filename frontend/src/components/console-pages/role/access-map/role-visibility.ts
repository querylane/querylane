import type { RoleKind } from "@/lib/roles/kinds";

type RoleMapVisibleKind = Exclude<"all" | RoleKind, "all">;

type RoleMapKindVisibility = Record<RoleMapVisibleKind, boolean>;

const normalizeSearch = (search: string | undefined) =>
  search?.trim().toLowerCase() ?? "";

const roleMatchesSearch = (roleName: string, search: string) =>
  search === "" || roleName.toLowerCase().includes(search);

export type { RoleMapKindVisibility, RoleMapVisibleKind };

export { normalizeSearch, roleMatchesSearch };
