import { createFileRoute } from "@tanstack/react-router";
import { BackendDatabasePage } from "@/components/console-pages/database/database-page";

const DatabasePage = () => {
  const { databaseId, instanceId } = Route.useParams();

  return (
    <BackendDatabasePage
      databaseId={databaseId}
      instanceId={instanceId}
      section="overview"
    />
  );
};

export const Route = createFileRoute(
  "/instances/$instanceId/databases/$databaseId/"
)({
  component: DatabasePage,
  loader: async ({ context, params }) => {
    const { databaseRouteDataQueries, prefetchRouteData } = await import(
      "@/lib/routes/data-prefetch"
    );

    prefetchRouteData(
      context,
      databaseRouteDataQueries({
        databaseId: params.databaseId,
        instanceId: params.instanceId,
        transport: context.transport,
      })
    );
  },
});
