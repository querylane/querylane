import type { useNavigate } from "@tanstack/react-router";
import { navigateToCanonicalAdminTarget } from "@/lib/admin/navigation";
import type { AdminPageId } from "@/lib/admin/scope";
import {
  resolveCanonicalAdminPageTarget,
  resolveNextAdminPage,
} from "@/lib/admin/target";
import type {
  PostgresDatabase,
  PostgresInstance,
} from "@/lib/database/resource-mappers";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";

type ScopeLevel = "none" | "instance" | "database";

interface RouteSelectionIds {
  databaseId?: string | undefined;
  instanceId?: string | undefined;
}

const resolveScopeLevel = (ids: RouteSelectionIds) => {
  if (isNonEmptyString(ids.databaseId)) {
    return "database";
  }

  if (isNonEmptyString(ids.instanceId)) {
    return "instance";
  }

  return "none";
};

type OverviewLevel = "instance" | "database";

const useCanonicalAdminNavigation =
  ({
    currentPage,
    navigate,
    persistSelection,
  }: {
    currentPage?: AdminPageId | undefined;
    navigate: ReturnType<typeof useNavigate>;
    persistSelection: (ids: RouteSelectionIds) => void;
  }) =>
  ({
    clearPageSearch,
    ids,
    overridePage,
  }: {
    clearPageSearch?: boolean | undefined;
    ids: RouteSelectionIds;
    overridePage?: AdminPageId | undefined;
  }) => {
    const targetScope = resolveScopeLevel(ids);

    const targetPage =
      overridePage ??
      resolveNextAdminPage({
        currentPage,
        targetScope,
      });

    if (!targetPage) {
      return;
    }

    const target = resolveCanonicalAdminPageTarget({
      ids,
      page: targetPage,
    });

    if (!target) {
      return;
    }

    persistSelection(ids);

    handleNavigationResult(
      navigateToCanonicalAdminTarget(navigate, target, {
        clearPageSearch,
        currentPage,
        targetPage,
      }),
      { area: `db-navigation.${targetPage}` }
    );
  };

const useNavigationCallbacks = ({
  currentPage,
  effDatabaseId,
  instanceId,
  navigate,
  persistSelection,
}: {
  currentPage?: AdminPageId | undefined;
  effDatabaseId?: string | undefined;
  instanceId?: string | undefined;
  navigate: ReturnType<typeof useNavigate>;
  persistSelection: (ids: RouteSelectionIds) => void;
}) => {
  const navigateToSelection = useCanonicalAdminNavigation({
    currentPage,
    navigate,
    persistSelection,
  });

  const navigateToInstance = (instance: PostgresInstance) => {
    navigateToSelection({
      ids: {
        databaseId: instance.id === instanceId ? effDatabaseId : undefined,
        instanceId: instance.id,
      },
    });
  };

  const navigateToDatabase = (
    database: PostgresDatabase,
    options?: { overridePage?: AdminPageId }
  ) => {
    if (!isNonEmptyString(instanceId)) {
      return;
    }

    navigateToSelection({
      clearPageSearch:
        isNonEmptyString(effDatabaseId) && database.id !== effDatabaseId,
      ids: {
        databaseId: database.id,
        instanceId,
      },
      overridePage: options?.overridePage,
    });
  };

  const viewOverview = (level: OverviewLevel) => {
    navigateToSelection({
      ids: {
        databaseId: effDatabaseId,
        instanceId,
      },
      overridePage:
        level === "instance" ? "instance.overview" : "database.overview",
    });
  };

  return {
    navigateToDatabase,
    navigateToInstance,
    viewOverview,
  };
};

export type { RouteSelectionIds, ScopeLevel };

export { resolveScopeLevel, useNavigationCallbacks };
