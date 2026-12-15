import type { NavigateFn } from "@tanstack/react-router";
import type { AdminPageId } from "@/lib/admin/scope";
import { resolveScopeLevel } from "@/lib/admin/scope-level";
import type { InstanceLayoutSearch } from "@/lib/admin/search";
import type { InstanceRolesSearch } from "@/lib/instance/roles-search";
import {
  isInstanceRolesTab,
  isInstanceRolesType,
} from "@/lib/instance/roles-search";
import { isNonEmptyString } from "@/lib/value-guards";
import type { CanonicalAdminPageTarget, RouteSelectionIds } from "./target";
import {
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

const shouldPreservePageSearch = ({
  clearPageSearch = false,
  currentPage,
  targetPage,
}: CanonicalAdminSearchOptions) =>
  Boolean(currentPage && targetPage === currentPage && !clearPageSearch);

const buildCanonicalAdminSearch = (
  previous: InstanceLayoutSearch,
  {
    clearPageSearch = false,
    currentPage,
    targetPage,
  }: CanonicalAdminSearchOptions
) => {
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
};

const buildCanonicalRolesSearch = (
  previous: InstanceLayoutSearch & { type?: unknown },
  searchOptions: CanonicalAdminSearchOptions
) => {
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
};

const navigateToCanonicalAdminTarget = async (
  navigate: NavigateFn,
  target: CanonicalAdminPageTarget,
  searchOptions: CanonicalAdminSearchOptions
) => {
  await navigate({
    ...target,
    search: (previous) =>
      target.to === "/instances/$instanceId/roles"
        ? buildCanonicalRolesSearch(previous, searchOptions)
        : buildCanonicalAdminSearch(previous, searchOptions),
  });
};

const resolveLegacyAdminPageRedirect = ({
  currentPage,
  ids,
  search,
}: {
  currentPage?: AdminPageId | undefined;
  ids: RouteSelectionIds;
  search: InstanceLayoutSearch;
}) => {
  if (!isNonEmptyString(search.page)) {
    return null;
  }

  const targetPage = resolveNextAdminPage({
    currentPage,
    targetScope: resolveScopeLevel(ids),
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
};

export {
  buildCanonicalAdminSearch,
  buildCanonicalRolesSearch,
  navigateToCanonicalAdminTarget,
  resolveLegacyAdminPageRedirect,
};
