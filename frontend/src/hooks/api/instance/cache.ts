import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import type { QueryClient } from "@tanstack/react-query";
import { observeTask } from "@/lib/background-task";
import { captureException, logger } from "@/lib/diagnostics";
import { createConnectMethodQueryKey } from "@/lib/rpc/query-key";
import { isUnknownArray } from "@/lib/value-guards";
import type {
  Instance,
  ListInstancesResponse,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ListInstancesResponseSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { listInstances } from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";
import { listAllInstancesQueryOptions } from "./list";

const queryKeyReferencesInstanceResource: (
  value: unknown,
  instanceName: string
) => boolean = (value, instanceName) => {
  if (typeof value === "string") {
    return value === instanceName || value.startsWith(`${instanceName}/`);
  }

  if (isUnknownArray(value)) {
    return value.some((part) =>
      queryKeyReferencesInstanceResource(part, instanceName)
    );
  }

  if (value !== null && typeof value === "object") {
    return Object.values(value).some((part) =>
      queryKeyReferencesInstanceResource(part, instanceName)
    );
  }

  return false;
};

const queryKeyIsUnscopedOrUsesTransport = (
  value: unknown,
  transportKey: string | undefined
) => {
  if (!isUnknownArray(value) || value[0] !== "connect-query") {
    return true;
  }

  const [, options] = value;

  return (
    options !== null &&
    typeof options === "object" &&
    "transport" in options &&
    options.transport === transportKey
  );
};

const refreshInstanceMutationCaches = async ({
  activeDescendantQueryHashes,
  methodQueryKey,
  queryClient,
}: {
  activeDescendantQueryHashes: ReadonlySet<string>;
  methodQueryKey: readonly unknown[];
  queryClient: QueryClient;
}) => {
  const activeLists = {
    queryKey: methodQueryKey,
    type: "active" as const,
  };

  const activeDescendantFilters = {
    predicate: (query: { queryHash: string }) =>
      activeDescendantQueryHashes.has(query.queryHash),
    type: "active" as const,
  };

  await Promise.all([
    queryClient.cancelQueries(activeLists, { revert: false, silent: true }),
    queryClient.cancelQueries(activeDescendantFilters, { silent: true }),
  ]);

  await Promise.all([
    queryClient.refetchQueries(activeLists, {
      throwOnError: true,
    }),
    queryClient.refetchQueries(activeDescendantFilters, {
      throwOnError: true,
    }),
  ]);
};

export const runInstanceMutationCacheFollowUp = ({
  instanceName,
  queryClient,
  transport,
  updateInstances,
}: {
  instanceName: string;
  queryClient: QueryClient;
  transport: Transport;
  updateInstances: ((instances: Instance[]) => Instance[]) | undefined;
}) => {
  const canonicalQueryKey = listAllInstancesQueryOptions({
    transport,
  }).queryKey;

  const canonicalData =
    queryClient.getQueryData<ListInstancesResponse>(canonicalQueryKey);

  let canonicalDataToRestore = canonicalData;

  if (canonicalData && updateInstances) {
    canonicalDataToRestore = create(ListInstancesResponseSchema, {
      instances: updateInstances(canonicalData.instances),
      nextPageToken: canonicalData.nextPageToken,
    });
  }

  const methodQueryKey = createConnectMethodQueryKey({
    method: listInstances,
    transport,
  });

  const methodQueries = queryClient
    .getQueryCache()
    .findAll({ queryKey: methodQueryKey });

  const methodQueryHashes = new Set(
    methodQueries.map((query) => query.queryHash)
  );

  const descendantQueries = instanceName
    ? queryClient.getQueryCache().findAll({
        predicate: (query) =>
          !methodQueryHashes.has(query.queryHash) &&
          queryKeyIsUnscopedOrUsesTransport(
            query.queryKey,
            methodQueryKey[1].transport
          ) &&
          queryKeyReferencesInstanceResource(query.queryKey, instanceName),
      })
    : [];

  const activeDescendantQueryHashes = new Set<string>();
  const disabledObservedDescendantQueryHashes = new Set<string>();

  for (const query of descendantQueries) {
    if (query.isActive()) {
      activeDescendantQueryHashes.add(query.queryHash);
    } else if (query.getObserversCount() > 0) {
      disabledObservedDescendantQueryHashes.add(query.queryHash);
    }
  }

  queryClient.removeQueries({
    predicate: (query) => query.getObserversCount() === 0,
    queryKey: methodQueryKey,
  });

  if (instanceName) {
    queryClient.removeQueries({
      predicate: (query) =>
        !methodQueryHashes.has(query.queryHash) &&
        query.getObserversCount() === 0 &&
        queryKeyIsUnscopedOrUsesTransport(
          query.queryKey,
          methodQueryKey[1].transport
        ) &&
        queryKeyReferencesInstanceResource(query.queryKey, instanceName),
    });
  }

  if (canonicalDataToRestore) {
    queryClient.setQueryData(canonicalQueryKey, canonicalDataToRestore);
  }

  observeTask(
    queryClient.invalidateQueries({
      predicate: (query) => !query.isActive(),
      queryKey: methodQueryKey,
      refetchType: "none",
    }),
    captureException
  );

  observeTask(
    queryClient.invalidateQueries({
      predicate: (query) =>
        disabledObservedDescendantQueryHashes.has(query.queryHash),
      refetchType: "none",
    }),
    captureException
  );

  observeTask(
    refreshInstanceMutationCaches({
      activeDescendantQueryHashes,
      methodQueryKey,
      queryClient,
    }),
    (refreshError: unknown) => {
      logger.warn("Instance mutation cache refresh failed", {
        error:
          refreshError instanceof Error
            ? refreshError.message
            : String(refreshError),
        instanceName,
      });
    }
  );
};
