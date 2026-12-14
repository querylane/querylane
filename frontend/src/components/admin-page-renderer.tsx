"use client";

import { lazy, Suspense } from "react";
import type { AdminPageId, InstanceLayoutSearch } from "@/lib/admin-page";
import { isNonEmptyString } from "@/lib/value-guards";

const BackendDatabasePage = lazy(async () => {
  const module = await import("@/components/console-pages/database-page");
  return { default: module.BackendDatabasePage };
});
const BackendDatabaseExtensionsPage = lazy(async () => {
  const module = await import(
    "@/components/console-pages/database-extensions-page"
  );
  return { default: module.BackendDatabaseExtensionsPage };
});
const BackendInstancePage = lazy(async () => {
  const module = await import("@/components/console-pages/instance-page");
  return { default: module.BackendInstancePage };
});
const DataExplorerPage = lazy(async () => {
  const module = await import("@/features/data-explorer/data-explorer-page");
  return { default: module.DataExplorerPage };
});
const SqlWorkbenchPage = lazy(async () => {
  const module = await import("@/features/sql-workbench/sql-workbench-page");
  return { default: module.SqlWorkbenchPage };
});
const InstanceRolesPage = lazy(async () => {
  const module = await import("@/components/console-pages/instance-roles-page");
  return { default: module.InstanceRolesPage };
});

interface RouteIds {
  databaseId?: string;
  instanceId?: string;
}

interface AdminPageRendererProps {
  page: AdminPageId;
  routeIds: RouteIds;
  search: InstanceLayoutSearch;
}

function AdminPageFallback() {
  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-3">
        <div className="h-4 w-24 rounded bg-muted" />
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-4 w-full max-w-xl rounded bg-muted" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-28 rounded-xl border bg-card" />
        <div className="h-28 rounded-xl border bg-card" />
        <div className="h-28 rounded-xl border bg-card" />
      </div>
      <span className="sr-only">Loading page content</span>
    </div>
  );
}

function InstanceAdminPageContent({
  instanceId,
  page,
}: {
  instanceId: string | undefined;
  page: AdminPageId;
}) {
  if (!isNonEmptyString(instanceId)) {
    return null;
  }
  switch (page) {
    case "instance.activity":
      return (
        <BackendInstancePage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
          section="activity"
        />
      );
    case "instance.overview":
      return (
        <BackendInstancePage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
          section="overview"
        />
      );
    case "instance.roles":
      return (
        <InstanceRolesPage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
        />
      );
    case "instance.configuration":
      return (
        <BackendInstancePage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
          section="configuration"
        />
      );
    case "database.explorer":
    case "database.extensions":
    case "database.overview":
    case "database.sql":
    case "database.workbench":
    default:
      return null;
  }
}

function DatabaseAdminPageContent({
  databaseId,
  instanceId,
  page,
  search,
}: {
  databaseId: string | undefined;
  instanceId: string | undefined;
  page: AdminPageId;
  search: InstanceLayoutSearch;
}) {
  if (
    !(
      isNonEmptyString(instanceId) &&
      typeof databaseId === "string" &&
      databaseId.length > 0
    )
  ) {
    return null;
  }

  switch (page) {
    case "database.overview":
      return (
        <BackendDatabasePage
          databaseId={databaseId}
          instanceId={instanceId}
          section="overview"
        />
      );
    case "database.extensions":
      return (
        <BackendDatabaseExtensionsPage
          databaseId={databaseId}
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
        />
      );
    case "database.workbench":
      return (
        <SqlWorkbenchPage databaseId={databaseId} instanceId={instanceId} />
      );
    case "database.explorer":
      return (
        <DataExplorerPage
          databaseId={databaseId}
          instanceId={instanceId}
          search={{
            category: search.category,
            name: search.name,
            schema: search.schema,
          }}
        />
      );
    case "database.sql":
      return (
        <SqlWorkbenchPage databaseId={databaseId} instanceId={instanceId} />
      );
    case "instance.activity":
    case "instance.configuration":
    case "instance.overview":
    case "instance.roles":
    default:
      return null;
  }
}

function AdminPageContent({ page, routeIds, search }: AdminPageRendererProps) {
  if (page.startsWith("instance.")) {
    return (
      <InstanceAdminPageContent instanceId={routeIds.instanceId} page={page} />
    );
  }

  return (
    <DatabaseAdminPageContent
      databaseId={routeIds.databaseId}
      instanceId={routeIds.instanceId}
      page={page}
      search={search}
    />
  );
}

export function AdminPageRenderer(props: AdminPageRendererProps) {
  return (
    <Suspense fallback={<AdminPageFallback />}>
      <AdminPageContent {...props} />
    </Suspense>
  );
}
