"use client";

import { pages } from "@/lib/admin/permissions";
import type { AdminPageId } from "@/lib/admin/scope";
import { resolveCanonicalAdminPageTarget } from "@/lib/admin/target";
import type { useDb } from "@/lib/database/context-state";
import type { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { matchesQuery } from "./search";

interface NavigationTarget {
  label: string;
  page: AdminPageId;
  summary: string;
}

const NAVIGATION_TARGETS: readonly NavigationTarget[] = [
  {
    label: "Overview",
    page: "database.overview",
    summary: "database",
  },
  {
    label: "Data Explorer",
    page: "database.explorer",
    summary: "tables · views",
  },
  {
    label: "SQL workbench",
    page: "database.sql",
    summary: "run read-only queries",
  },
  {
    label: "Roles",
    page: "instance.roles",
    summary: "users and grants",
  },
  {
    label: "Extensions",
    page: "database.extensions",
    summary: "installed modules",
  },
  {
    label: "Configuration",
    page: "instance.configuration",
    summary: "connection details",
  },
  {
    label: "Instance overview",
    page: "instance.overview",
    summary: "instance",
  },
];

const DEFAULT_NAVIGATION_LIMIT = 4;

const SEARCH_NAVIGATION_LIMIT = 8;

type NavigationIds = ReturnType<typeof useDb>["navigationIds"];

const selectNavigationTargets = (
  ids: NavigationIds,
  query: string,
  can: (permission: Permission) => boolean
) => {
  const limit = query ? SEARCH_NAVIGATION_LIMIT : DEFAULT_NAVIGATION_LIMIT;

  return NAVIGATION_TARGETS.filter((target) => {
    if (!can(pages[target.page])) {
      return false;
    }

    const routeTarget = resolveCanonicalAdminPageTarget({
      ids,
      page: target.page,
    });

    return Boolean(routeTarget && matchesQuery(target.label, query));
  }).slice(0, limit);
};

export { type NavigationTarget, selectNavigationTargets };
