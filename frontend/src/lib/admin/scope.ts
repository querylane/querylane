"use client";

import type { FileRoutesByTo } from "@/routeTree.gen";

const routes = [
  { id: "instance.overview", scope: "instance", to: "/instances/$instanceId" },
  {
    id: "instance.activity",
    scope: "instance",
    to: "/instances/$instanceId/activity",
  },
  {
    id: "instance.configuration",
    scope: "instance",
    to: "/instances/$instanceId/configuration",
  },
  {
    id: "instance.roles",
    scope: "instance",
    to: "/instances/$instanceId/roles",
  },
  {
    id: "database.overview",
    scope: "database",
    to: "/instances/$instanceId/databases/$databaseId",
  },
  {
    id: "database.explorer",
    scope: "database",
    to: "/instances/$instanceId/databases/$databaseId/explorer",
  },
  {
    id: "database.extensions",
    scope: "database",
    to: "/instances/$instanceId/databases/$databaseId/extensions",
  },
  {
    id: "database.sql",
    scope: "database",
    to: "/instances/$instanceId/databases/$databaseId/sql",
  },
  {
    id: "database.workbench",
    scope: "database",
    to: "/instances/$instanceId/databases/$databaseId/workbench",
  },
] as const satisfies readonly {
  id: string;
  scope: "instance" | "database";
  to: keyof FileRoutesByTo;
}[];

type AdminPage = (typeof routes)[number];

type AdminPageId = AdminPage["id"];

type AdminSelectionScope = "none" | AdminPage["scope"];

const ADMIN_PAGES: ReadonlyMap<string, AdminPage> = new Map(
  routes.map((page) => [page.id, page])
);

const defaultPage = {
  none: undefined,
  instance: "instance.overview",
  database: "database.overview",
} as const satisfies Record<AdminSelectionScope, AdminPageId | undefined>;

const getDefaultAdminPageForScope = (scope: AdminSelectionScope) =>
  defaultPage[scope];

const canRenderAdminPageAtScope = (
  page: AdminPageId,
  scope: AdminSelectionScope
) =>
  scope === "database" ||
  (scope === "instance" && ADMIN_PAGES.get(page)?.scope === "instance");

const resolveRequestedAdminPageForScope = (
  value: unknown,
  scope: AdminSelectionScope
) => {
  const requested =
    typeof value === "string" ? ADMIN_PAGES.get(value) : undefined;

  if (!requested || canRenderAdminPageAtScope(requested.id, scope)) {
    return requested?.id;
  }

  return getDefaultAdminPageForScope(scope);
};

export type { AdminPageId, AdminSelectionScope };

export {
  ADMIN_PAGES,
  canRenderAdminPageAtScope,
  getDefaultAdminPageForScope,
  resolveRequestedAdminPageForScope,
};
