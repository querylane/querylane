import type { AdminPageId, AdminSelectionScope } from "@/lib/admin/scope";
import {
  ADMIN_PAGES,
  canRenderAdminPageAtScope,
  getDefaultAdminPageForScope,
} from "@/lib/admin/scope";
import { isNonEmptyString } from "@/lib/value-guards";

interface RouteSelectionIds {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
}

const resolveNextAdminPage = ({
  currentPage,
  targetScope,
}: {
  currentPage?: AdminPageId | undefined;
  targetScope: AdminSelectionScope;
}) => {
  if (currentPage && canRenderAdminPageAtScope(currentPage, targetScope)) {
    return currentPage;
  }

  return getDefaultAdminPageForScope(targetScope);
};

const resolveCanonicalAdminPageTarget = ({
  ids,
  page,
}: {
  ids: RouteSelectionIds;
  page: AdminPageId;
}) => {
  const route = ADMIN_PAGES.get(page);
  const { instanceId, databaseId } = ids;

  if (!(route && isNonEmptyString(instanceId))) {
    return null;
  }

  if (route.scope === "instance") {
    return { params: { instanceId }, to: route.to };
  }

  return isNonEmptyString(databaseId)
    ? { params: { databaseId, instanceId }, to: route.to }
    : null;
};

type CanonicalAdminPageTarget = NonNullable<
  ReturnType<typeof resolveCanonicalAdminPageTarget>
>;

export type { CanonicalAdminPageTarget, RouteSelectionIds };

export { resolveCanonicalAdminPageTarget, resolveNextAdminPage };
