import type { MessageInitShape } from "@bufbuild/protobuf";
import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import type { QueryClient } from "@tanstack/react-query";
import { hashKey } from "@tanstack/react-query";
import { observeTask } from "@/lib/background-task";
import { captureException, logger } from "@/lib/diagnostics";
import { QUERY_STALE_TIME } from "@/lib/query/defaults";
import { createConnectMethodQueryKey } from "@/lib/rpc/query-key";
import { isUnknownArray } from "@/lib/value-guards";
import type {
  Instance,
  ListInstancesResponse,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { ListInstancesResponseSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { listInstances } from "@/protogen/querylane/console/v1alpha1/instance-InstanceService_connectquery";
import {
  DEFAULT_ALL_INSTANCES_QUERY_INPUT,
  listAllInstancesQueryOptions,
} from "./list";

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
  canonicalQueryHash,
  methodQueryKey,
  queryClient,
  transport,
}: {
  activeDescendantQueryHashes: ReadonlySet<string>;
  canonicalQueryHash: string;
  methodQueryKey: readonly unknown[];
  queryClient: QueryClient;
  transport: Transport;
}) => {
  const activeNoncanonicalListFilters = {
    predicate: (query: { queryHash: string }) =>
      query.queryHash !== canonicalQueryHash,
    queryKey: methodQueryKey,
    type: "active" as const,
  };

  const activeDescendantFilters = {
    predicate: (query: { queryHash: string }) =>
      activeDescendantQueryHashes.has(query.queryHash),
    type: "active" as const,
  };

  await Promise.all([
    queryClient.cancelQueries(activeNoncanonicalListFilters, { silent: true }),
    queryClient.cancelQueries(activeDescendantFilters, { silent: true }),
  ]);

  await Promise.all([
    queryClient.refetchQueries(activeNoncanonicalListFilters, {
      throwOnError: true,
    }),
    queryClient.refetchQueries(activeDescendantFilters, {
      throwOnError: true,
    }),
    refreshAllInstancesCache({ queryClient, transport }),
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

  const canonicalQueryHash = hashKey(canonicalQueryKey);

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
      predicate: (query) =>
        query.queryHash !== canonicalQueryHash &&
        query.getObserversCount() > 0 &&
        !query.isActive(),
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
      canonicalQueryHash,
      methodQueryKey,
      queryClient,
      transport,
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

export const refreshAllInstancesCache = async ({
  input,
  queryClient,
  transport,
}: {
  input?: MessageInitShape<(typeof listInstances)["input"]>;
  queryClient: QueryClient;
  transport: Transport;
}) => {
  const cacheQueryOptions = listAllInstancesQueryOptions({
    input: input ?? DEFAULT_ALL_INSTANCES_QUERY_INPUT,
    transport,
  });

  await queryClient.cancelQueries(
    { exact: true, queryKey: cacheQueryOptions.queryKey },
    { revert: false, silent: true }
  );

  return await queryClient.query({
    ...cacheQueryOptions,
    staleTime: QUERY_STALE_TIME.immediate,
  });
};
