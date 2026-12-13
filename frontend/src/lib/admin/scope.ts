"use client";

/**
 * Canonical admin page identifiers.
 *
 * The URL pathname is canonical for the current page + required resource scope.
 * The `page` search-param remains as a legacy compatibility override for
 * older deep links and redirects back to the canonical route.
 */
type AdminPageId =
  | "instance.overview"
  | "instance.activity"
  | "instance.roles"
  | "instance.configuration"
  | "database.overview"
  | "database.extensions"
  | "database.explorer"
  | "database.sql"
  | "database.workbench";

type AdminSelectionScope = "none" | "instance" | "database";

const ADMIN_PAGE_IDS: readonly AdminPageId[] = [
  "instance.overview",
  "instance.activity",
  "instance.roles",
  "instance.configuration",
  "database.overview",
  "database.extensions",
  "database.explorer",
  "database.sql",
  "database.workbench",
] as const;

const ADMIN_PAGE_MIN_SCOPE: Record<
  AdminPageId,
  Exclude<AdminSelectionScope, "none">
> = {
  "database.explorer": "database",
  "database.extensions": "database",
  "database.overview": "database",
  "database.sql": "database",
  "database.workbench": "database",
  "instance.activity": "instance",
  "instance.configuration": "instance",
  "instance.overview": "instance",
  "instance.roles": "instance",
};

function isValidAdminPageId(value: string): value is AdminPageId {
  return (ADMIN_PAGE_IDS as readonly string[]).includes(value);
}

function parseAdminPageId(value: unknown) {
  return typeof value === "string" && isValidAdminPageId(value)
    ? value
    : undefined;
}

const SCOPE_RANKS: Record<string, number> = {
  database: 2,
  instance: 1,
};

function getScopeRank(scope: AdminSelectionScope) {
  return SCOPE_RANKS[scope] ?? 0;
}

function canRenderAdminPageAtScope(
  page: AdminPageId,
  scope: AdminSelectionScope
) {
  return getScopeRank(scope) >= getScopeRank(ADMIN_PAGE_MIN_SCOPE[page]);
}

function getDefaultAdminPageForScope(scope: AdminSelectionScope) {
  switch (scope) {
    case "instance":
      return "instance.overview";
    case "database":
      return "database.overview";
    case "none":
    default:
      return undefined;
  }
}

function resolveRequestedAdminPageForScope(
  value: unknown,
  scope: AdminSelectionScope
) {
  const requestedPage = parseAdminPageId(value);

  if (!requestedPage) {
    return undefined;
  }

  return canRenderAdminPageAtScope(requestedPage, scope)
    ? requestedPage
    : getDefaultAdminPageForScope(scope);
}

export type { AdminPageId, AdminSelectionScope };

export {
  canRenderAdminPageAtScope,
  getDefaultAdminPageForScope,
  resolveRequestedAdminPageForScope,
};
