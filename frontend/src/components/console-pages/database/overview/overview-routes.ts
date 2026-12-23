const EXPLORER_ROUTE =
  "/instances/$instanceId/databases/$databaseId/explorer" as const;

const INSTANCE_ROUTE = "/instances/$instanceId" as const;

interface ExplorerParams {
  databaseId: string;
  instanceId: string;
}

export type { ExplorerParams };

export { EXPLORER_ROUTE, INSTANCE_ROUTE };
