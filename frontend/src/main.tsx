import { TransportProvider } from "@connectrpc/connect-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { RouteErrorView } from "@/components/shell/route/error-view";
import { initializeUiObservation } from "@/features/agent-drafts/ui-observation";
import { observeTask } from "@/lib/background-task";
import { captureException, logger } from "@/lib/diagnostics";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { createReactRootErrorHandlers } from "@/lib/errors/react-root";
import { reportAppUiError } from "@/lib/errors/reporting";
import { queryClient } from "@/lib/query/client";
import {
  getDefaultPreload,
  getDefaultPreloadStaleTime,
  getDefaultViewTransition,
} from "@/lib/routes/router-options";
import { transport } from "@/lib/rpc/transport";
import { useSetupStore } from "@/stores/setup/store";

import { routeTree } from "./routeTree.gen";
import "./index.css";

const TanStackDevtools = import.meta.env.DEV
  ? lazy(async () => {
      const loaded = await import(
        "@/components/integrations/tanstack-query/tanstack-devtools"
      );

      return { default: loaded.TanStackDevtools };
    })
  : null;

const router = createRouter({
  context: { queryClient, transport },
  defaultErrorComponent: RouteErrorView,
  defaultOnCatch: (error) => {
    reportAppUiError(
      normalizeAppUiError(error, {
        area: "router",
        source: "router",
      })
    );
  },
  defaultPreload: getDefaultPreload(),
  defaultPreloadStaleTime: getDefaultPreloadStaleTime(),
  defaultViewTransition: getDefaultViewTransition(),
  routeTree,
});

router.subscribe("onResolved", (event) => {
  if (!(event.hrefChanged || event.pathChanged)) {
    return;
  }

  const activeMatch = router.state.matches.at(-1);
  const routeId = activeMatch?.routeId ?? "unknown-route";
  const routePath = activeMatch?.fullPath ?? event.toLocation.pathname;

  logger.debug(logger.fmt`Navigation resolved for ${routePath}`, {
    routeId,
  });
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.querySelector("#root");

if (!rootElement) {
  throw new Error("Missing #root element in index.html");
}

initializeUiObservation();

observeTask(useSetupStore.getState().bootstrap(), captureException);

createRoot(rootElement, createReactRootErrorHandlers()).render(
  <StrictMode>
    <TransportProvider transport={transport}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        {TanStackDevtools ? (
          <Suspense fallback={null}>
            <TanStackDevtools router={router} />
          </Suspense>
        ) : null}
      </QueryClientProvider>
    </TransportProvider>
  </StrictMode>
);
