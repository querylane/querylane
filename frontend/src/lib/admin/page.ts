"use client";

import {
  type AdminPageId,
  type AdminSelectionScope,
  canRenderAdminPageAtScope,
  getDefaultAdminPageForScope,
  resolveRequestedAdminPageForScope,
} from "./scope";

function isRolesPath(pathname: string) {
  return pathname.endsWith("/roles") || pathname.includes("/roles/");
}

function isDatabasePath(segments: string[]) {
  return segments[2] === "databases" && segments[3] !== undefined;
}

function isInstanceAdminRoot(segments: string[]) {
  return segments[2] === "admin" && segments[3] === undefined;
}

const DATABASE_PAGE_BY_SEGMENT: Record<string, AdminPageId> = {
  explorer: "database.explorer",
  extensions: "database.extensions",
  sql: "database.sql",
  workbench: "database.workbench",
};

function resolveDatabasePageFromSegment(segment: string | undefined) {
  return segment === undefined
    ? "database.overview"
    : (DATABASE_PAGE_BY_SEGMENT[segment] ?? "database.overview");
}

function resolveImplicitAdminPageFromPathname(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);

  if (pathname.endsWith("/configuration")) {
    return "instance.configuration";
  }

  if (pathname.endsWith("/activity")) {
    return "instance.activity";
  }

  if (isRolesPath(pathname)) {
    return "instance.roles";
  }

  if (isDatabasePath(segments)) {
    return resolveDatabasePageFromSegment(segments[4]);
  }

  if (isInstanceAdminRoot(segments)) {
    return undefined;
  }

  return pathname.includes("/instances/") ? "instance.overview" : undefined;
}

function resolveImplicitAdminPageFromRouteId(routeId: string | undefined) {
  switch (routeId) {
    case "/instances/$instanceId/activity":
      return "instance.activity";
    case "/instances/$instanceId/configuration":
      return "instance.configuration";
    case "/instances/$instanceId/roles":
    case "/instances/$instanceId/roles/":
    case "/instances/$instanceId/roles/$roleId":
      return "instance.roles";
    case "/instances/$instanceId/databases/$databaseId/explorer":
      return "database.explorer";
    case "/instances/$instanceId/databases/$databaseId/workbench":
      return "database.workbench";
    case "/instances/$instanceId/databases/$databaseId/extensions":
      return "database.extensions";
    case "/instances/$instanceId/databases/$databaseId/sql":
      return "database.sql";
    case "/instances/$instanceId/databases/$databaseId/":
      return "database.overview";
    case "/instances/$instanceId":
    case "/instances/$instanceId/":
      return "instance.overview";
    case undefined:
    default:
      return undefined;
  }
}

function resolveCurrentAdminPage({
  pathname,
  scope,
  value,
}: {
  pathname: string;
  scope: AdminSelectionScope;
  value: unknown;
}) {
  const requestedPage = resolveRequestedAdminPageForScope(value, scope);

  if (requestedPage) {
    return requestedPage;
  }

  const implicitPage = resolveImplicitAdminPageFromPathname(pathname);

  if (implicitPage && canRenderAdminPageAtScope(implicitPage, scope)) {
    return implicitPage;
  }

  return getDefaultAdminPageForScope(scope);
}

export {
  resolveCurrentAdminPage,
  resolveImplicitAdminPageFromPathname,
  resolveImplicitAdminPageFromRouteId,
};
