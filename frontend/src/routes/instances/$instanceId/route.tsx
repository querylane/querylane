import {
  createFileRoute,
  Outlet,
  redirect,
  retainSearchParams,
  useMatches,
} from "@tanstack/react-router";
import { NotFoundState } from "@/components/section-feedback/not-found-state";
import { AdminPageRenderer } from "@/components/shell/admin/page-renderer";
import { DatabaseLayout } from "@/components/shell/database-layout";
import { resolveLegacyAdminPageRedirect } from "@/lib/admin/navigation";
import { resolveImplicitAdminPageFromRouteId } from "@/lib/admin/page";
import { resolveRequestedAdminPageForScope } from "@/lib/admin/scope";
import { resolveScopeLevel } from "@/lib/admin/scope-level";
import {
  instanceLayoutSearchSchema,
  PAGE_SEARCH_KEYS,
} from "@/lib/admin/search";
import {
  parseRouteIdsFromPathname,
  useCurrentRouteIds,
} from "@/lib/routes/ids";
import { isNonEmptyString } from "@/lib/value-guards";
import { InstanceLayoutErrorComponent } from "@/routes/instances/$instanceId/instance-layout-error";

const InstanceLayoutRoute = () => {
  const search = Route.useSearch();
  const routeIds = useCurrentRouteIds();

  const requestedPage = isNonEmptyString(search.page)
    ? resolveRequestedAdminPageForScope(
        search.page,
        resolveScopeLevel(routeIds)
      )
    : undefined;

  const matchedPage = useMatches({
    select: (matches) =>
      resolveImplicitAdminPageFromRouteId(matches.at(-1)?.routeId),
  });

  const layoutPage = requestedPage ?? matchedPage;

  return (
    <DatabaseLayout {...(layoutPage === undefined ? {} : { page: layoutPage })}>
      {requestedPage ? (
        <AdminPageRenderer
          page={requestedPage}
          routeIds={routeIds}
          search={search}
        />
      ) : (
        <Outlet />
      )}
    </DatabaseLayout>
  );
};

const InstanceNotFoundComponent = () => (
  <NotFoundState containerClassName="min-h-[60vh]" />
);

export const Route = createFileRoute("/instances/$instanceId")({
  beforeLoad: ({ location, search }) => {
    const routeIds = parseRouteIdsFromPathname(location.pathname);

    const page = resolveRequestedAdminPageForScope(
      search.page,
      resolveScopeLevel(routeIds)
    );

    const legacyRedirect = resolveLegacyAdminPageRedirect({
      currentPage: page,
      ids: routeIds,
      search,
    });

    if (legacyRedirect) {
      redirect({
        ...legacyRedirect,
        throw: true,
        replace: true,
      });
    }
  },
  component: InstanceLayoutRoute,
  errorComponent: InstanceLayoutErrorComponent,
  loader: async ({ context, params }) => {
    const { instanceRouteDataQueries, prefetchRouteData } = await import(
      "@/lib/routes/data-prefetch"
    );

    prefetchRouteData(
      context,
      instanceRouteDataQueries({
        instanceId: params.instanceId,
        transport: context.transport,
      })
    );
  },
  notFoundComponent: InstanceNotFoundComponent,
  search: {
    middlewares: [retainSearchParams([...PAGE_SEARCH_KEYS])],
  },
  validateSearch: instanceLayoutSearchSchema,
});
