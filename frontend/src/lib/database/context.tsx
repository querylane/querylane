"use client";

import { useLocation, useNavigate } from "@tanstack/react-router";
import React from "react";
import {
  CONSOLE_CONFIG_STATIC_QUERY_OPTIONS,
  useGetConsoleConfigQuery,
} from "@/hooks/api/console";
import { useGetDatabaseQuery } from "@/hooks/api/database/detail";
import {
  databasesForInstanceQueryInput,
  useListAllDatabasesQuery,
} from "@/hooks/api/database/list";
import { useGetInstanceQuery } from "@/hooks/api/instance/detail";
import {
  DEFAULT_ALL_INSTANCES_QUERY_INPUT,
  useListAllInstancesQuery,
} from "@/hooks/api/instance/list";
import { resolveCurrentAdminPage } from "@/lib/admin/page";
import type { DbContextType } from "@/lib/database/context-state";
import { DbContext } from "@/lib/database/context-state";
import type { RouteSelectionIds } from "@/lib/database/navigation";
import {
  resolveScopeLevel,
  useNavigationCallbacks,
} from "@/lib/database/navigation";
import type {
  PersistedNavigationSelection,
  PersistedNavigationSelectionStore,
} from "@/lib/database/persistence";
import {
  arePersistedSelectionsEqual,
  readPersistedNavigationSelectionStore,
  writePersistedNavigationSelectionStore,
} from "@/lib/database/persistence";
import {
  buildResourceCollectionQueryState,
  resolveDatabaseCollectionState,
} from "@/lib/database/query-state";
import type {
  PostgresDatabase,
  PostgresInstance,
} from "@/lib/database/resource-mappers";
import {
  createFallbackDatabase,
  mapDatabase,
  mapInstance,
} from "@/lib/database/resource-mappers";
import {
  pickSelectedResource,
  resolveSelectedResource,
  resolveValidSelectionId,
} from "@/lib/domain/db-selection-utils";
import { buildDatabaseName, buildInstanceName } from "@/lib/resources/names";
import { useCurrentRouteIds } from "@/lib/routes/ids";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const EMPTY_DB_ARRAY: PostgresDatabase[] = [];
const EMPTY_INSTANCE_ARRAY: PostgresInstance[] = [];

const useSelectedInstanceResource = ({
  canReadInstances,
  instances,
  routeInstanceId,
}: {
  canReadInstances: boolean;
  instances: PostgresInstance[];
  routeInstanceId?: string | undefined;
}) => {
  const enabled = canReadInstances && isNonEmptyString(routeInstanceId);

  const selectedInstanceQuery = useGetInstanceQuery(
    enabled ? { name: buildInstanceName(routeInstanceId) } : undefined,
    {
      enabled,
      refetchOnReconnect: true,
    }
  );

  const queryInstance = enabled
    ? selectedInstanceQuery.data?.instance
    : undefined;

  const selectedInstance = queryInstance
    ? mapInstance(queryInstance)
    : pickSelectedResource(instances, routeInstanceId);

  return {
    selectedInstance,
    selectedInstanceQuery,
  };
};

const useSelectedDatabase = ({
  databases,
  databasesQueryEnabled,
  databaseId,
  instanceId,
  routeDatabaseId,
}: {
  databases: PostgresDatabase[];
  databasesQueryEnabled: boolean;
  databaseId?: string | undefined;
  instanceId?: string | undefined;
  routeDatabaseId?: string | undefined;
}) => {
  const listedDatabase = pickSelectedResource(databases, databaseId);

  const hydrateSelection =
    databasesQueryEnabled &&
    !isNonEmptyString(routeDatabaseId) &&
    listedDatabase === null;

  const input =
    hydrateSelection &&
    isNonEmptyString(instanceId) &&
    isNonEmptyString(databaseId)
      ? { name: buildDatabaseName(instanceId, databaseId) }
      : undefined;

  const selectedDatabaseQuery = useGetDatabaseQuery(input, {
    enabled: input !== undefined,
  });

  const queryDatabase = input
    ? selectedDatabaseQuery.data?.database
    : undefined;

  const routeDatabase =
    isNonEmptyString(instanceId) && isNonEmptyString(routeDatabaseId)
      ? createFallbackDatabase(instanceId, routeDatabaseId)
      : null;

  return resolveSelectedResource({
    fallbackItem: routeDatabase,
    items: databases,
    queryItem: queryDatabase ? mapDatabase(queryDatabase) : null,
    selectedId: databaseId,
  });
};

const resolveDatabaseSelectionId = ({
  databases,
  enabled,
  isPending,
  persistedDatabaseId,
  routeDatabaseId,
}: {
  databases: PostgresDatabase[];
  enabled: boolean;
  isPending: boolean;
  persistedDatabaseId?: string | undefined;
  routeDatabaseId?: string | undefined;
}) => {
  if (isNonEmptyString(routeDatabaseId)) {
    return routeDatabaseId;
  }

  return enabled
    ? resolveValidSelectionId({
        candidateId:
          persistedDatabaseId ??
          databases.find((database) => !database.isSystemDatabase)?.id ??
          databases[0]?.id,
        items: databases,
        loaded: !isPending,
      })
    : undefined;
};

const usePersistedNavigationSelections = (canReadCatalog: boolean) => {
  const [store, setStore] = React.useState<PersistedNavigationSelectionStore>(
    () => readPersistedNavigationSelectionStore()
  );

  const persistSelection = (ids: RouteSelectionIds) => {
    if (!(canReadCatalog && isNonEmptyString(ids.instanceId))) {
      return;
    }

    const nextSelection: PersistedNavigationSelection = {
      databaseId: ids.databaseId,
    };

    const instanceKey = ids.instanceId;

    setStore((previous) => {
      const currentSelection = previous[instanceKey] ?? {};

      if (arePersistedSelectionsEqual(currentSelection, nextSelection)) {
        return previous;
      }

      const nextStore = { ...previous, [instanceKey]: nextSelection };

      writePersistedNavigationSelectionStore(nextStore);

      return nextStore;
    });
  };

  return { persistSelection, store };
};

const getPersistedSelection = (
  store: PersistedNavigationSelectionStore,
  instanceId: string | undefined
) => (isNonEmptyString(instanceId) ? (store[instanceId] ?? {}) : {});

const useDbProviderValue = () => {
  const navigate = useNavigate({ from: "/" });

  const location = useLocation({
    select: (current) => ({
      pathname: current.pathname,
      search: current.search,
    }),
  });

  const routeIds = useCurrentRouteIds();
  const { instanceId, databaseId: routeDatabaseId } = routeIds;
  const viewLevel = resolveScopeLevel(routeIds);

  const currentPage = resolveCurrentAdminPage({
    pathname: location.pathname,
    scope: viewLevel,
    value: location.search.page,
  });

  const permissionsQuery = useGetConsoleConfigQuery(
    undefined,
    CONSOLE_CONFIG_STATIC_QUERY_OPTIONS
  );

  const permissions = permissionsQuery.isSuccess
    ? permissionsQuery.data.effectivePermissions
    : [];

  const canReadInstances = permissions.includes(Permission.INSTANCES_READ);
  const canReadCatalog = permissions.includes(Permission.CATALOG_READ);

  const { persistSelection, store: persistedNavigationSelectionStore } =
    usePersistedNavigationSelections(canReadCatalog);

  const instancesQuery = useListAllInstancesQuery(
    DEFAULT_ALL_INSTANCES_QUERY_INPUT,
    {
      enabled: canReadInstances,
      refetchOnReconnect: true,
    }
  );

  const instances = canReadInstances
    ? (instancesQuery.data?.instances.map(mapInstance) ?? EMPTY_INSTANCE_ARRAY)
    : EMPTY_INSTANCE_ARRAY;

  const { selectedInstance, selectedInstanceQuery } =
    useSelectedInstanceResource({
      canReadInstances,
      instances,
      routeInstanceId: instanceId,
    });

  const databasesQueryEnabled =
    canReadCatalog &&
    isNonEmptyString(instanceId) &&
    selectedInstance?.status === "connected";

  const databasesQuery = useListAllDatabasesQuery(
    isNonEmptyString(instanceId)
      ? databasesForInstanceQueryInput(instanceId)
      : undefined,
    {
      enabled: databasesQueryEnabled,
    }
  );

  const databases = databasesQueryEnabled
    ? (databasesQuery.data?.databases.map(mapDatabase) ?? EMPTY_DB_ARRAY)
    : EMPTY_DB_ARRAY;

  const persistedSelection = getPersistedSelection(
    persistedNavigationSelectionStore,
    instanceId
  );

  const databaseId = resolveDatabaseSelectionId({
    databases,
    enabled: databasesQueryEnabled,
    isPending: databasesQuery.isPending,
    persistedDatabaseId: persistedSelection.databaseId,
    routeDatabaseId,
  });

  const effectiveIds: RouteSelectionIds = {
    databaseId,
    instanceId,
  };

  const persistSelectionRef = React.useRef(persistSelection);

  const syncPersistSelectionRef = function syncPersistSelectionRef() {
    persistSelectionRef.current = persistSelection;
  };

  React.useEffect(syncPersistSelectionRef);

  const persistEffectiveSelection = function persistEffectiveSelection() {
    if (databasesQueryEnabled) {
      persistSelectionRef.current({ databaseId, instanceId });
    }
  };

  React.useEffect(persistEffectiveSelection, [
    databaseId,
    databasesQueryEnabled,
    instanceId,
  ]);

  const queryStates = {
    databases: resolveDatabaseCollectionState({
      canReadCatalog,
      databasesQuery,
      databasesQueryEnabled,
      hasData: databases.length > 0,
      instanceId,
      permissionsQuery,
      selectedInstanceQuery,
    }),
    instances: buildResourceCollectionQueryState({
      hasData: instances.length > 0,
      query: canReadInstances ? instancesQuery : permissionsQuery,
      suppressedReason:
        permissionsQuery.isSuccess && !canReadInstances
          ? "permission-denied"
          : null,
    }),
  };

  const selectedDatabase = useSelectedDatabase({
    databaseId,
    databases,
    databasesQueryEnabled,
    instanceId,
    routeDatabaseId,
  });

  const retryInstanceCatalog = async () => {
    await Promise.allSettled([
      permissionsQuery.isError && permissionsQuery.refetch(),
      instancesQuery.isEnabled && instancesQuery.refetch(),
      selectedInstanceQuery.isEnabled && selectedInstanceQuery.refetch(),
      databasesQuery.isEnabled && databasesQuery.refetch(),
    ]);
  };

  const navigationCallbacks = useNavigationCallbacks({
    currentPage,
    effDatabaseId: databaseId,
    instanceId,
    navigate,
    persistSelection,
  });

  const scopeLevel = resolveScopeLevel(effectiveIds);

  const value: DbContextType = {
    databases,
    instances,
    navigateToDatabase: navigationCallbacks.navigateToDatabase,
    navigateToInstance: navigationCallbacks.navigateToInstance,
    navigationIds: effectiveIds,
    queryStates,
    retryInstanceCatalog,
    scopeLevel,
    selectedDatabase,
    selectedInstance,
    viewLevel,
    viewOverview: navigationCallbacks.viewOverview,
  };

  return value;
};

const DbProvider = ({ children }: { children: React.ReactNode }) => {
  const value = useDbProviderValue();

  return <DbContext.Provider value={value}>{children}</DbContext.Provider>;
};

export { DbProvider };
