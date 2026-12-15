"use client";

import { lazy, Suspense } from "react";
import type { AdminPageId } from "@/lib/admin/scope";
import type { InstanceLayoutSearch } from "@/lib/admin/search";
import { isNonEmptyString } from "@/lib/value-guards";

const BackendDatabasePage = lazy(async () => {
  const { BackendDatabasePage: Page } = await import(
    "@/components/console-pages/database/database-page"
  );

  return { default: Page };
});

const BackendDatabaseExtensionsPage = lazy(async () => {
  const { BackendDatabaseExtensionsPage: Page } = await import(
    "@/components/console-pages/database/extensions/database-extensions-page"
  );

  return { default: Page };
});

const BackendInstancePage = lazy(async () => {
  const { BackendInstancePage: Page } = await import(
    "@/components/console-pages/instance/instance-page"
  );

  return { default: Page };
});

const DataExplorerPage = lazy(async () => {
  const { DataExplorerPage: Page } = await import(
    "@/features/data-explorer/data-explorer-page"
  );

  return { default: Page };
});

const SqlWorkbenchPage = lazy(async () => {
  const { SqlWorkbenchPage: Page } = await import(
    "@/features/sql-workbench/page"
  );

  return { default: Page };
});

const InstanceRolesPage = lazy(async () => {
  const { InstanceRolesPage: Page } = await import(
    "@/components/console-pages/role/directory/instance-roles-page"
  );

  return { default: Page };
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

const AdminPageFallback = () => (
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

const getDatabaseScope = (
  instanceId: string,
  databaseId: string | undefined
) => (isNonEmptyString(databaseId) ? { databaseId, instanceId } : null);

const AdminPageContent = ({
  page,
  routeIds,
  search,
}: AdminPageRendererProps) => {
  const { instanceId, databaseId } = routeIds;

  if (!isNonEmptyString(instanceId)) {
    return null;
  }

  const databaseScope = getDatabaseScope(instanceId, databaseId);

  switch (page) {
    case "instance.activity": {
      return (
        <BackendInstancePage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
          section="activity"
        />
      );
    }
    case "instance.overview": {
      return (
        <BackendInstancePage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
          section="overview"
        />
      );
    }
    case "instance.roles": {
      return (
        <InstanceRolesPage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
        />
      );
    }
    case "instance.configuration": {
      return (
        <BackendInstancePage
          instanceId={instanceId}
          searchRoute="/instances/$instanceId"
          section="configuration"
        />
      );
    }

    case "database.overview": {
      return databaseScope ? (
        <BackendDatabasePage {...databaseScope} section="overview" />
      ) : null;
    }
    case "database.extensions": {
      return databaseScope ? (
        <BackendDatabaseExtensionsPage
          {...databaseScope}
          searchRoute="/instances/$instanceId"
        />
      ) : null;
    }
    case "database.sql":
    case "database.workbench": {
      return databaseScope ? <SqlWorkbenchPage {...databaseScope} /> : null;
    }
    case "database.explorer": {
      return databaseScope ? (
        <DataExplorerPage
          {...databaseScope}
          search={{
            category: search.category,
            name: search.name,
            schema: search.schema,
          }}
        />
      ) : null;
    }
    default: {
      return null;
    }
  }
};

export const AdminPageRenderer = (props: AdminPageRendererProps) => (
  <Suspense fallback={<AdminPageFallback />}>
    <AdminPageContent {...props} />
  </Suspense>
);
