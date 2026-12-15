import { createFileRoute } from "@tanstack/react-router";
import { dataExplorerSearchSchema } from "@/features/data-explorer/data-explorer-route-search";
import { preloadSelectedTableDetail } from "@/features/data-explorer/objects/lazy-table-detail";
import { DatabaseExplorerRoute } from "@/routes/instances/$instanceId/databases/$databaseId/database-explorer-page";

export const Route = createFileRoute(
  "/instances/$instanceId/databases/$databaseId/explorer"
)({
  beforeLoad: ({ search }) => {
    preloadSelectedTableDetail(search);
  },
  component: DatabaseExplorerRoute,
  loader: async ({ context, deps, params }) => {
    const { explorerRouteDataQueries, prefetchRouteData } = await import(
      "@/lib/routes/data-prefetch"
    );

    prefetchRouteData(
      context,
      explorerRouteDataQueries({
        databaseId: params.databaseId,
        instanceId: params.instanceId,
        search: deps,
        transport: context.transport,
      })
    );
  },
  loaderDeps: ({ search }) => ({
    category: search.category,
    name: search.name,
    schema: search.schema,
  }),
  validateSearch: dataExplorerSearchSchema,
});
