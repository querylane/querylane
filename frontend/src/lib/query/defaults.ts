import { Code, ConnectError } from "@connectrpc/connect";

const DEFAULT_QUERY_GC_TIME_MS = 300_000;

const ONE_MINUTE_IN_MILLISECONDS = 60_000;

const TWO_MINUTES_IN_MILLISECONDS = 2 * ONE_MINUTE_IN_MILLISECONDS;

const FIVE_MINUTES_IN_MILLISECONDS = DEFAULT_QUERY_GC_TIME_MS;

const UNAVAILABLE_QUERY_RETRY_DELAY_MS = 2000;

const UNAVAILABLE_QUERY_RETRY_LIMIT = 1;

const shouldRetryQuery = (failureCount: number, error: unknown) => {
  if (failureCount >= UNAVAILABLE_QUERY_RETRY_LIMIT) {
    return false;
  }

  return error instanceof ConnectError && error.code === Code.Unavailable;
};

export const QUERY_STALE_TIME = {
  adminOps: 5000,
  databaseList: TWO_MINUTES_IN_MILLISECONDS,
  default: TWO_MINUTES_IN_MILLISECONDS,
  explainPlan: 0,
  extensionList: TWO_MINUTES_IN_MILLISECONDS,
  immediate: 0,
  instanceDetail: TWO_MINUTES_IN_MILLISECONDS,
  instanceList: FIVE_MINUTES_IN_MILLISECONDS,
  publicGrants: 15_000,
  roleDefaultPrivileges: 15_000,
  roleGrants: 15_000,
  roleList: FIVE_MINUTES_IN_MILLISECONDS,
  roleOwnedObjects: 15_000,
  schemaList: TWO_MINUTES_IN_MILLISECONDS,
  selectedDatabase: TWO_MINUTES_IN_MILLISECONDS,
  static: Number.POSITIVE_INFINITY,
  tableMetadata: FIVE_MINUTES_IN_MILLISECONDS,
  tableRows: 0,
} as const;

export const QUERY_DEFAULTS = {
  gcTime: DEFAULT_QUERY_GC_TIME_MS,
  refetchOnReconnect: true,
  refetchOnWindowFocus: false,
  retry: shouldRetryQuery,
  retryDelay: UNAVAILABLE_QUERY_RETRY_DELAY_MS,
  staleTime: QUERY_STALE_TIME.default,
} as const;

export const MUTATION_DEFAULTS = {
  retry: false,
} as const;

export { ONE_MINUTE_IN_MILLISECONDS };
