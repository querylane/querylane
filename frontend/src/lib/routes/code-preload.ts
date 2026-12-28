import type { AnyRoute, AnyRouter } from "@tanstack/react-router";
import { logger } from "@/lib/diagnostics";
import { canPreloadRouteCode } from "@/lib/routes/router-options";

/** Unlike preloadRoute, this cannot run guards or data loaders. */
export const preloadRouteCode = async (
  router: Pick<AnyRouter, "loadRouteChunk">,
  route: AnyRoute
) => {
  if (!canPreloadRouteCode()) {
    return;
  }

  try {
    await router.loadRouteChunk(route);
  } catch (error) {
    logger.warn("Route code preload failed", { error, routeId: route.id });
  }
};
