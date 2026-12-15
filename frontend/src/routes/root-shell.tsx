import type { ErrorComponentProps } from "@tanstack/react-router";
import { Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { AgentAccessIntegration } from "@/components/access/agent-access";
import { UrlListColumnsProvider } from "@/components/resource-controls/list-columns-provider";
import { NotFoundState } from "@/components/section-feedback/not-found-state";
import { BootGate } from "@/components/shell/boot-gate";
import { AppErrorRedirectController } from "@/components/shell/errors/redirect-controller";
import { AppShellFrame } from "@/components/shell/frame";
import { RouteAnnouncer } from "@/components/shell/route/announcer";
import { RouteErrorView } from "@/components/shell/route/error-view";
import { Toaster } from "@/components/ui/feedback/toast";
import { TooltipProvider } from "@/components/ui/overlays/tooltip";
import { initializeUiObservation } from "@/features/agent-drafts/ui-observation";
import { DbProvider } from "@/lib/database/context";
import { ThemeProvider } from "@/theme/provider";

const LazyDatabaseLayout = lazy(async () => {
  const loaded = await import("@/components/shell/database-layout");

  return {
    default: loaded.DatabaseLayout,
  };
});

export const RootComponent = () => {
  useEffect(initializeUiObservation, []);

  return (
    <ThemeProvider defaultTheme="system">
      <TooltipProvider>
        <AgentAccessIntegration />
        <RouteAnnouncer />
        <AppErrorRedirectController />
        <UrlListColumnsProvider>
          <BootGate>
            <DbProvider>
              <Outlet />
            </DbProvider>
          </BootGate>
        </UrlListColumnsProvider>
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  );
};

export const RootErrorComponent = ({ error, reset }: ErrorComponentProps) => (
  <ThemeProvider defaultTheme="system">
    <TooltipProvider>
      <AppShellFrame>
        <RouteErrorView error={error} reset={reset} />
      </AppShellFrame>
    </TooltipProvider>
  </ThemeProvider>
);

/**
 * The root notFoundComponent renders inside RootComponent's outlet, so the
 * providers (theme, tooltip, DbProvider) are still mounted and the real app
 * shell — header with instance selector, sidebar — can frame the 404. The
 * static AppShellFrame only bridges the lazy-chunk load.
 */
export const RootNotFoundComponent = () => (
  <Suspense
    fallback={
      <AppShellFrame>
        <NotFoundState />
      </AppShellFrame>
    }
  >
    <LazyDatabaseLayout>
      <NotFoundState containerClassName="min-h-[60vh]" />
    </LazyDatabaseLayout>
  </Suspense>
);
