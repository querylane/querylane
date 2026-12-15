import { ONE_MINUTE_IN_MILLISECONDS, QUERY_STALE_TIME } from "./defaults";

export const STATIC_QUERY_OPTIONS = {
  refetchOnMount: false,
  refetchOnReconnect: false,
  refetchOnWindowFocus: false,
  staleTime: QUERY_STALE_TIME.static,
} as const;

/**
 * Auto-refresh cadence for the admin ops page. It is a live debugging
 * surface: the job queue and replica liveness change on heartbeat/probe
 * cadence (15-30s), catalog sync and storage change slower. Polling stops
 * when the tab is hidden (refetchIntervalInBackground stays false).
 */
export const ADMIN_OPS_REFETCH_INTERVALS = {
  catalogSync: 30_000,
  jobQueue: 10_000,
  replicas: 10_000,
  storage: ONE_MINUTE_IN_MILLISECONDS,
} as const;

export const RESOURCE_QUERY_OPTIONS = {
  adminOps: {
    staleTime: QUERY_STALE_TIME.adminOps,
  },
  databaseList: {
    staleTime: QUERY_STALE_TIME.databaseList,
  },
  explainPlan: {
    staleTime: QUERY_STALE_TIME.explainPlan,
  },
  extensionList: {
    staleTime: QUERY_STALE_TIME.extensionList,
  },
  instanceDetail: {
    staleTime: QUERY_STALE_TIME.instanceDetail,
  },
  instanceList: {
    staleTime: QUERY_STALE_TIME.instanceList,
  },
  publicGrants: {
    staleTime: QUERY_STALE_TIME.publicGrants,
  },
  roleDefaultPrivileges: {
    staleTime: QUERY_STALE_TIME.roleDefaultPrivileges,
  },
  roleGrants: {
    staleTime: QUERY_STALE_TIME.roleGrants,
  },
  roleList: {
    staleTime: QUERY_STALE_TIME.roleList,
  },
  roleOwnedObjects: {
    staleTime: QUERY_STALE_TIME.roleOwnedObjects,
  },
  schemaList: {
    staleTime: QUERY_STALE_TIME.schemaList,
  },
  selectedDatabase: {
    staleTime: QUERY_STALE_TIME.selectedDatabase,
  },
  tableMetadata: {
    staleTime: QUERY_STALE_TIME.tableMetadata,
  },
  tableRows: {
    staleTime: QUERY_STALE_TIME.tableRows,
  },
} as const;

export const INTENT_PREFETCH_POLICY = {
  delayMs: 150,
} as const;
