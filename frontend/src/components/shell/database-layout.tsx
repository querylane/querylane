"use client";

import { CatchBoundary, useLocation } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { PermissionPage } from "@/components/access/permission-gate";
import { DEFAULT_CONFIG_FILE_PATH } from "@/components/instance-connection/config-managed/guidance";
import { CommandPaletteProvider } from "@/components/querylane-ui/command-palette/palette";
import { SidebarInset } from "@/components/querylane-ui/sidebar/layout";
import { SidebarProvider } from "@/components/querylane-ui/sidebar/provider";
import { AdminHeader } from "@/components/shell/admin/header/header";
import { AdminKeyboardShortcuts } from "@/components/shell/admin/keyboard-shortcuts";
import { InternalStorageRecoveryDialog } from "@/components/shell/errors/internal-storage-recovery";
import { KeyboardShortcutsProvider } from "@/components/shell/keyboard-shortcuts";
import { RouteErrorView } from "@/components/shell/route/error-view";
import { RouteProgressBar } from "@/components/shell/route/progress-bar";
import type { AdminPageId } from "@/lib/admin/scope";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { reportAppUiError } from "@/lib/errors/reporting";
import { ExplorerSidebarSlotProvider } from "@/lib/explorer/sidebar-slot";
import { cn } from "@/lib/utils";
import { useSetupStore } from "@/stores/setup/store";

const AppSidebar = lazy(() =>
  import("@/components/shell/workspace-sidebar/app-sidebar").then((module) => ({
    default: module.AppSidebar,
  }))
);

function SidebarFallback({ isExplorerRoute }: { isExplorerRoute: boolean }) {
  if (isExplorerRoute) {
    return (
      <aside
        className="hidden w-(--sidebar-width) shrink-0 flex-col gap-1.5 border-r bg-sidebar px-2 pt-2 lg:flex"
        role="status"
      >
        <div className="h-8 rounded bg-sidebar-accent" />
        <div className="h-7 rounded bg-sidebar-accent" />
        <div className="mt-1 space-y-1.5 px-1">
          <div className="h-7 w-2/3 rounded bg-sidebar-accent" />
          <div className="h-7 w-1/2 rounded bg-sidebar-accent" />
          <div className="h-7 w-3/5 rounded bg-sidebar-accent" />
          <div className="h-7 w-2/5 rounded bg-sidebar-accent" />
        </div>
        <span className="sr-only">Loading object browser</span>
      </aside>
    );
  }

  return (
    <aside
      className="hidden w-(--sidebar-width) shrink-0 border-r bg-sidebar p-3 lg:flex lg:flex-col"
      role="status"
    >
      <div className="mb-4 h-8 rounded bg-sidebar-accent" />
      <div className="space-y-2">
        <div className="h-7 rounded bg-sidebar-accent" />
        <div className="h-7 rounded bg-sidebar-accent" />
        <div className="h-7 rounded bg-sidebar-accent" />
      </div>
      <span className="sr-only">Loading navigation</span>
    </aside>
  );
}

function ShellContentBoundary({ children }: { children: React.ReactNode }) {
  const locationKey = useLocation({ select: (location) => location.href });

  return (
    <CatchBoundary
      errorComponent={RouteErrorView}
      getResetKey={() => locationKey}
      onCatch={(error) => {
        reportAppUiError(
          normalizeAppUiError(error, {
            area: "shell-content",
            source: "runtime",
          })
        );
      }}
    >
      {children}
    </CatchBoundary>
  );
}

export function DatabaseLayout({
  children,
  page,
}: {
  children: React.ReactNode;
  page?: AdminPageId;
}) {
  const showDegradedBanner = useSetupStore((state) => state.showDegradedBanner);

  const configFilePath = useSetupStore(
    (state) =>
      (state.onboardingState?.configFilePath ?? "") || DEFAULT_CONFIG_FILE_PATH
  );

  const isExplorerRoute =
    page === "database.explorer" ||
    page === "database.sql" ||
    page === "database.workbench";

  const isFullBleedRoute = isExplorerRoute;
  const mainPaddingClass = isFullBleedRoute ? "p-0" : "p-4 sm:p-6 lg:p-8";

  const mainOverflowClass = isFullBleedRoute
    ? "overflow-hidden"
    : "overflow-auto";

  const isWideRoute = isFullBleedRoute;

  return (
    <KeyboardShortcutsProvider>
      <CommandPaletteProvider>
        <SidebarProvider
          className={cn(
            "!h-svh !max-h-svh",
            isExplorerRoute && "[--sidebar-width:19rem]"
          )}
        >
          <AdminKeyboardShortcuts />
          <ExplorerSidebarSlotProvider>
            <div className="flex min-h-0 min-w-0 flex-1">
              <Suspense
                fallback={<SidebarFallback isExplorerRoute={isExplorerRoute} />}
              >
                <AppSidebar page={page} />
              </Suspense>
              <SidebarInset className="relative min-w-0">
                <AdminHeader />
                <RouteProgressBar />
                {showDegradedBanner ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
                    <output>
                      Meta database unavailable. Querylane is running in
                      degraded mode.
                    </output>
                    <InternalStorageRecoveryDialog
                      configFilePath={configFilePath}
                    />
                  </div>
                ) : null}
                <div
                  className={cn(
                    "relative min-w-0 flex-1 [:root:active-view-transition-type(page-navigation)_&]:[view-transition-name:page-content]",
                    mainOverflowClass,
                    mainPaddingClass
                  )}
                >
                  <div
                    className={cn(
                      "w-full",
                      isWideRoute
                        ? "h-full max-w-none"
                        : "mx-auto max-w-[1200px]"
                    )}
                  >
                    <ShellContentBoundary>
                      <PermissionPage page={page}>{children}</PermissionPage>
                    </ShellContentBoundary>
                  </div>
                </div>
              </SidebarInset>
            </div>
          </ExplorerSidebarSlotProvider>
        </SidebarProvider>
      </CommandPaletteProvider>
    </KeyboardShortcutsProvider>
  );
}
