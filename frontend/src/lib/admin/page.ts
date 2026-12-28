"use client";

import type { AdminPageId, AdminSelectionScope } from "./scope";
import {
  ADMIN_PAGES,
  canRenderAdminPageAtScope,
  getDefaultAdminPageForScope,
  resolveRequestedAdminPageForScope,
} from "./scope";

const pageByRouteId = new Map<string, AdminPageId>([
  ...Array.from(
    ADMIN_PAGES.values(),
    ({ id, to }) => [id === "database.overview" ? `${to}/` : to, id] as const
  ),
  ["/instances/$instanceId/", "instance.overview"],
  ["/instances/$instanceId/roles/", "instance.roles"],
  ["/instances/$instanceId/roles/$roleId", "instance.roles"],
]);

const resolveImplicitAdminPageFromRouteId = (routeId: string | undefined) =>
  routeId === undefined ? undefined : pageByRouteId.get(routeId);

const resolveImplicitAdminPageFromPathname = (pathname: string) => {
  const [root, instanceId, section, databaseId, page] = pathname
    .split("/")
    .filter(Boolean);

  const inScope =
    root === "instances" &&
    instanceId !== undefined &&
    !(section === "admin" && databaseId === undefined);

  if (inScope && section === "databases" && databaseId !== undefined) {
    const path = `/instances/$instanceId/databases/$databaseId/${page ?? ""}`;

    return pageByRouteId.get(path) ?? "database.overview";
  }

  const path = `/instances/$instanceId/${section ?? ""}`;

  return inScope ? (pageByRouteId.get(path) ?? "instance.overview") : undefined;
};

const resolveCurrentAdminPage = ({
  pathname,
  scope,
  value,
}: {
  pathname: string;
  scope: AdminSelectionScope;
  value: unknown;
}) => {
  const requestedPage = resolveRequestedAdminPageForScope(value, scope);

  if (requestedPage) {
    return requestedPage;
  }

  const implicitPage = resolveImplicitAdminPageFromPathname(pathname);

  if (implicitPage && canRenderAdminPageAtScope(implicitPage, scope)) {
    return implicitPage;
  }

  return getDefaultAdminPageForScope(scope);
};

export {
  resolveCurrentAdminPage,
  resolveImplicitAdminPageFromPathname,
  resolveImplicitAdminPageFromRouteId,
};
