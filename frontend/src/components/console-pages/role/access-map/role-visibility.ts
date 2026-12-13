import type { RoleKind } from "@/lib/roles/kinds";

type RoleMapVisibleKind = Exclude<"all" | RoleKind, "all">;

type RoleMapKindVisibility = Record<RoleMapVisibleKind, boolean>;

function normalizeSearch(search: string | undefined) {
  return search?.trim().toLowerCase() ?? "";
}

function roleMatchesSearch(roleName: string, search: string) {
  return search === "" || roleName.toLowerCase().includes(search);
}

export type { RoleMapKindVisibility, RoleMapVisibleKind };

export { normalizeSearch, roleMatchesSearch };
