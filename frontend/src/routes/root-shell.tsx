import type { ErrorComponentProps } from "@tanstack/react-router";
import { Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { AgentAccessIntegration } from "@/components/agent-access";
import { AppErrorRedirectController } from "@/components/app-error-redirect-controller";
import { AppShellFrame } from "@/components/app-shell-frame";
import { BootGate } from "@/components/boot-gate";
import { UrlListColumnsProvider } from "@/components/list-columns-provider";
import { NotFoundState } from "@/components/not-found-state";
import { RouteAnnouncer } from "@/components/route-announcer";
import { RouteErrorView } from "@/components/route-error-view";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { initializeUiObservation } from "@/features/agent-drafts/ui-observation";
import { DbProvider } from "@/lib/db-context";
import { ThemeProvider } from "@/theme-provider";

const LazyDatabaseLayout = lazy(async () => {
  const module = await import("@/components/database-layout");
  return { default: module.DatabaseLayout };
});

export function RootComponent() {
  useEffect(function observeUiChanges() {
    return initializeUiObservation();
  }, []);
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
}

export function RootErrorComponent({ error, reset }: ErrorComponentProps) {
  return (
    <ThemeProvider defaultTheme="system">
      <TooltipProvider>
        <AppShellFrame>
          <RouteErrorView error={error} reset={reset} />
        </AppShellFrame>
      </TooltipProvider>
    </ThemeProvider>
  );
}

/**
 * The root notFoundComponent renders inside RootComponent's outlet, so the
 * providers (theme, tooltip, DbProvider) are still mounted and the real app
 * shell — header with instance selector, sidebar — can frame the 404. The
 * static AppShellFrame only bridges the lazy-chunk load.
 */
export function RootNotFoundComponent() {
  return (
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
}
