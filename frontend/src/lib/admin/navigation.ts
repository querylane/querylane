import type { NavigateFn } from "@tanstack/react-router";
import type { AdminPageId } from "@/lib/admin/scope";
import type { InstanceLayoutSearch } from "@/lib/admin/search";
import { assertNever } from "@/lib/assert-never";
import {
  type InstanceRolesSearch,
  isInstanceRolesTab,
  isInstanceRolesType,
} from "@/lib/instance/roles-search";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  type CanonicalAdminPageTarget,
  type RouteSelectionIds,
  resolveCanonicalAdminPageTarget,
  resolveNextAdminPage,
} from "./target";

const CLEARED_PAGE_SEARCH: InstanceLayoutSearch = {
  category: undefined,
  name: undefined,
  page: undefined,
  q: undefined,
  schema: undefined,
  sort: undefined,
  tab: undefined,
};

interface CanonicalAdminSearchOptions {
  clearPageSearch?: boolean | undefined;
  currentPage?: AdminPageId | undefined;
  targetPage: AdminPageId;
}

function shouldPreservePageSearch({
  clearPageSearch = false,
  currentPage,
  targetPage,
}: CanonicalAdminSearchOptions) {
  return Boolean(currentPage && targetPage === currentPage && !clearPageSearch);
}

function buildCanonicalAdminSearch(
  previous: InstanceLayoutSearch,
  {
    clearPageSearch = false,
    currentPage,
    targetPage,
  }: CanonicalAdminSearchOptions
) {
  const baseSearch = shouldPreservePageSearch({
    clearPageSearch,
    currentPage,
    targetPage,
  })
    ? previous
    : CLEARED_PAGE_SEARCH;

  return {
    ...baseSearch,
    page: undefined,
  } satisfies InstanceLayoutSearch;
}

function buildCanonicalRolesSearch(
  previous: InstanceLayoutSearch & { type?: unknown },
  searchOptions: CanonicalAdminSearchOptions
) {
  const search = buildCanonicalAdminSearch(previous, searchOptions);

  const previousType =
    shouldPreservePageSearch(searchOptions) && typeof previous.type === "string"
      ? previous.type
      : undefined;

  return {
    ...search,
    tab: isInstanceRolesTab(search.tab) ? search.tab : undefined,
    type: isInstanceRolesType(previousType) ? previousType : undefined,
  } satisfies InstanceLayoutSearch & InstanceRolesSearch;
}

function navigateToCanonicalAdminTarget(
  navigate: NavigateFn,
  target: CanonicalAdminPageTarget,
  searchOptions: CanonicalAdminSearchOptions
) {
  switch (target.to) {
    case "/instances/$instanceId":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/activity":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/configuration":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/roles":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalRolesSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/databases/$databaseId":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/databases/$databaseId/extensions":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/databases/$databaseId/explorer":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    case "/instances/$instanceId/databases/$databaseId/sql":
    case "/instances/$instanceId/databases/$databaseId/workbench":
      return navigate({
        ...target,
        search: (previous) =>
          buildCanonicalAdminSearch(previous, searchOptions),
      });
    default:
      return assertNever(target);
  }
}

function resolveScopeLevelFromIds(ids: RouteSelectionIds) {
  if (isNonEmptyString(ids.databaseId)) {
    return "database";
  }

  if (isNonEmptyString(ids.instanceId)) {
    return "instance";
  }

  return "none";
}

function resolveLegacyAdminPageRedirect({
  currentPage,
  ids,
  search,
}: {
  currentPage?: AdminPageId | undefined;
  ids: RouteSelectionIds;
  search: InstanceLayoutSearch;
}) {
  if (!isNonEmptyString(search.page)) {
    return null;
  }

  const targetPage = resolveNextAdminPage({
    currentPage,
    targetScope: resolveScopeLevelFromIds(ids),
  });

  if (!targetPage) {
    return null;
  }

  const target = resolveCanonicalAdminPageTarget({
    ids,
    page: targetPage,
  });

  if (!target) {
    return null;
  }

  const searchOptions = { currentPage, targetPage };

  return {
    ...target,
    search:
      target.to === "/instances/$instanceId/roles"
        ? buildCanonicalRolesSearch(search, searchOptions)
        : buildCanonicalAdminSearch(search, searchOptions),
  } satisfies
    | (CanonicalAdminPageTarget & { search: InstanceLayoutSearch })
    | null;
}

export {
  buildCanonicalAdminSearch,
  buildCanonicalRolesSearch,
  navigateToCanonicalAdminTarget,
  resolveLegacyAdminPageRedirect,
};
