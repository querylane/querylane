import {
  type AdminPageId,
  canRenderAdminPageAtScope,
  getDefaultAdminPageForScope,
} from "@/lib/admin/scope";
import { isNonEmptyString } from "@/lib/value-guards";

type ScopeLevel = "none" | "instance" | "database";

interface RouteSelectionIds {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
}

type CanonicalAdminPageTarget =
  | {
      params: {
        instanceId: string;
      };
      to: "/instances/$instanceId";
    }
  | {
      params: {
        instanceId: string;
      };
      to: "/instances/$instanceId/activity";
    }
  | {
      params: {
        instanceId: string;
      };
      to: "/instances/$instanceId/configuration";
    }
  | {
      params: {
        instanceId: string;
      };
      to: "/instances/$instanceId/roles";
    }
  | {
      params: {
        databaseId: string;
        instanceId: string;
      };
      to: "/instances/$instanceId/databases/$databaseId";
    }
  | {
      params: {
        databaseId: string;
        instanceId: string;
      };
      to: "/instances/$instanceId/databases/$databaseId/extensions";
    }
  | {
      params: {
        databaseId: string;
        instanceId: string;
      };
      to: "/instances/$instanceId/databases/$databaseId/explorer";
    }
  | {
      params: {
        databaseId: string;
        instanceId: string;
      };
      to:
        | "/instances/$instanceId/databases/$databaseId/sql"
        | "/instances/$instanceId/databases/$databaseId/workbench";
    };

function resolveNextAdminPage({
  currentPage,
  targetScope,
}: {
  currentPage?: AdminPageId | undefined;
  targetScope: ScopeLevel;
}) {
  if (currentPage && canRenderAdminPageAtScope(currentPage, targetScope)) {
    return currentPage;
  }

  return getDefaultAdminPageForScope(targetScope);
}

function resolveCanonicalAdminPageTarget({
  ids,
  page,
}: {
  ids: RouteSelectionIds;
  page: AdminPageId;
}) {
  if (page.startsWith("instance.")) {
    return resolveCanonicalInstancePageTarget({ ids, page });
  }

  return resolveCanonicalDatabasePageTarget({ ids, page });
}

function resolveCanonicalInstancePageTarget({
  ids,
  page,
}: {
  ids: RouteSelectionIds;
  page: AdminPageId;
}) {
  if (!isNonEmptyString(ids.instanceId)) {
    return null;
  }

  switch (page) {
    case "instance.overview":
      return {
        params: { instanceId: ids.instanceId },
        to: "/instances/$instanceId",
      } satisfies CanonicalAdminPageTarget | null;
    case "instance.activity":
      return {
        params: { instanceId: ids.instanceId },
        to: "/instances/$instanceId/activity",
      } satisfies CanonicalAdminPageTarget | null;
    case "instance.configuration":
      return {
        params: { instanceId: ids.instanceId },
        to: "/instances/$instanceId/configuration",
      } satisfies CanonicalAdminPageTarget | null;
    case "instance.roles":
      return {
        params: { instanceId: ids.instanceId },
        to: "/instances/$instanceId/roles",
      } satisfies CanonicalAdminPageTarget | null;
    case "database.explorer":
    case "database.extensions":
    case "database.overview":
    case "database.sql":
    case "database.workbench":
    default:
      return null;
  }
}

function resolveCanonicalDatabasePageTarget({
  ids,
  page,
}: {
  ids: RouteSelectionIds;
  page: AdminPageId;
}) {
  if (
    !(
      isNonEmptyString(ids.instanceId) &&
      typeof ids.databaseId === "string" &&
      ids.databaseId.length > 0
    )
  ) {
    return null;
  }

  switch (page) {
    case "database.overview":
      return {
        params: {
          databaseId: ids.databaseId,
          instanceId: ids.instanceId,
        },
        to: "/instances/$instanceId/databases/$databaseId",
      } satisfies CanonicalAdminPageTarget | null;
    case "database.extensions":
      return {
        params: {
          databaseId: ids.databaseId,
          instanceId: ids.instanceId,
        },
        to: "/instances/$instanceId/databases/$databaseId/extensions",
      } satisfies CanonicalAdminPageTarget | null;
    case "database.explorer":
      return {
        params: {
          databaseId: ids.databaseId,
          instanceId: ids.instanceId,
        },
        to: "/instances/$instanceId/databases/$databaseId/explorer",
      } satisfies CanonicalAdminPageTarget | null;
    case "database.sql":
      return {
        params: {
          databaseId: ids.databaseId,
          instanceId: ids.instanceId,
        },
        to: "/instances/$instanceId/databases/$databaseId/sql",
      } satisfies CanonicalAdminPageTarget | null;
    case "database.workbench":
      return {
        params: {
          databaseId: ids.databaseId,
          instanceId: ids.instanceId,
        },
        to: "/instances/$instanceId/databases/$databaseId/workbench",
      } satisfies CanonicalAdminPageTarget | null;
    case "instance.activity":
    case "instance.configuration":
    case "instance.overview":
    case "instance.roles":
    default:
      return null;
  }
}

export type { CanonicalAdminPageTarget, RouteSelectionIds };

export { resolveCanonicalAdminPageTarget, resolveNextAdminPage };
