import type { UseQueryResult } from "@tanstack/react-query";
import type {
  ResourceCollectionQueryState,
  ResourceCollectionQueryStatus,
  ResourceCollectionSuppressedReason,
} from "@/lib/database/collection-state";
import { isNonEmptyString } from "@/lib/value-guards";

type QueryState = Pick<UseQueryResult, "error" | "isFetching" | "status">;

const buildResourceCollectionQueryState = ({
  hasData = false,
  query,
  suppressedReason = null,
}: {
  hasData?: boolean;
  query?: QueryState;
  suppressedReason?: ResourceCollectionSuppressedReason | null;
}) => {
  const isSuppressed = suppressedReason !== null;
  const activeQuery = isSuppressed ? undefined : query;
  const status: ResourceCollectionQueryStatus = activeQuery?.status ?? "idle";

  return {
    error: activeQuery?.error ?? null,
    hasData: !isSuppressed && hasData,
    hasResolved: isSuppressed || status === "success" || status === "error",
    isFetching: activeQuery?.isFetching ?? false,
    isPending: status === "pending",
    isSuppressed,
    status,
    suppressedReason,
  } satisfies ResourceCollectionQueryState;
};

const resolveDatabaseCollectionState = ({
  canReadCatalog,
  databasesQuery,
  databasesQueryEnabled,
  hasData,
  instanceId,
  permissionsQuery,
  selectedInstanceQuery,
}: {
  canReadCatalog: boolean;
  databasesQuery: QueryState;
  databasesQueryEnabled: boolean;
  hasData: boolean;
  instanceId: string | undefined;
  permissionsQuery: QueryState;
  selectedInstanceQuery: QueryState & { isEnabled: boolean };
}) => {
  if (permissionsQuery.status !== "success") {
    return buildResourceCollectionQueryState({ query: permissionsQuery });
  }

  if (!canReadCatalog) {
    return buildResourceCollectionQueryState({
      suppressedReason: "permission-denied",
    });
  }

  if (databasesQueryEnabled) {
    return buildResourceCollectionQueryState({
      hasData,
      query: databasesQuery,
    });
  }

  if (!isNonEmptyString(instanceId)) {
    return buildResourceCollectionQueryState({});
  }

  if (
    selectedInstanceQuery.isEnabled &&
    selectedInstanceQuery.status === "pending"
  ) {
    return buildResourceCollectionQueryState({ query: selectedInstanceQuery });
  }

  return buildResourceCollectionQueryState({
    suppressedReason: "instance-not-connected",
  });
};

export { buildResourceCollectionQueryState, resolveDatabaseCollectionState };
