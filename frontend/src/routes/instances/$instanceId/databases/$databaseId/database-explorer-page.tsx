import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Suspense, useLayoutEffect } from "react";
import { BrandedLoadingState } from "@/components/section-feedback/branded-loading-state";
import { Skeleton } from "@/components/ui/querylane/feedback/skeleton";
import { DataExplorerPage } from "@/features/data-explorer/data-explorer-page";
import {
  isExplorerSearchNormalized,
  normalizeExplorerSearch,
} from "@/features/data-explorer/use-data-explorer-state";
import { ExplorerSidebarPortal } from "@/lib/explorer/sidebar-slot";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";

const DatabaseExplorerLoadingShell = () => (
  <>
    <ExplorerSidebarPortal>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex flex-col gap-2 px-3 pt-3 pb-2">
          <Skeleton className="h-8" presentation="control" />
          <Skeleton className="h-8" presentation="control" />
          <Skeleton className="h-8" presentation="control" />
        </div>
        <output
          aria-label="Database objects"
          className="px-3 py-6 text-center text-sm text-muted-foreground"
        >
          Loading schemas…
        </output>
      </div>
    </ExplorerSidebarPortal>
    <section
      aria-label="Data Explorer"
      className="relative flex h-full min-w-0 flex-col overflow-hidden"
    >
      <div className="flex flex-1 items-center justify-center p-6">
        <BrandedLoadingState
          description="Preparing data explorer…"
          title="Data Explorer"
          variant="section"
        />
      </div>
    </section>
  </>
);

export const DatabaseExplorerRoute = () => {
  const { databaseId, instanceId } = useParams({
    from: "/instances/$instanceId/databases/$databaseId/explorer",
  });

  const search = useSearch({
    from: "/instances/$instanceId/databases/$databaseId/explorer",
  });

  const navigate = useNavigate({
    from: "/instances/$instanceId/databases/$databaseId/explorer",
  });

  const normalizedSearch = normalizeExplorerSearch(search);

  const normalizeExplorerUrlSearch = function normalizeExplorerUrlSearch() {
    if (!isExplorerSearchNormalized(search)) {
      handleNavigationResult(
        navigate({
          params: { databaseId, instanceId },
          replace: true,
          search: () => normalizedSearch,
        }),
        { area: "data-explorer.normalize-search" }
      );
    }
  };

  useLayoutEffect(normalizeExplorerUrlSearch, [
    databaseId,
    instanceId,
    navigate,
    normalizedSearch,
    search,
  ]);

  return (
    <Suspense fallback={<DatabaseExplorerLoadingShell />}>
      <DataExplorerPage
        databaseId={databaseId}
        instanceId={instanceId}
        search={normalizedSearch}
      />
    </Suspense>
  );
};

export { DatabaseExplorerLoadingShell };
