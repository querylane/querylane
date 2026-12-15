import { ChevronRight, Database } from "lucide-react";
import { useState } from "react";
import { DatabaseEncodingValue } from "@/components/console-pages/database/overview/database-encoding-value";
import {
  filterDatabasesByFacets,
  presentDatabaseEncodingOptions,
  presentDatabaseKindOptions,
  presentDatabaseOwnerOptions,
} from "@/components/console-pages/instance/instance-database-filters";
import type { DatabaseRow } from "@/components/console-pages/instance/page-types";
import { AsyncSectionState } from "@/components/section-feedback/async-section-state";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { Badge } from "@/components/ui/querylane/content/badge";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import { DataTableFilterToolbar } from "@/components/ui/tables/data-table/filter-toolbar";
import type { DataTableFilterFacet } from "@/components/ui/tables/data-table/filter-types";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { usePermissions } from "@/hooks/api/console";
import type { useDb } from "@/lib/database/context-state";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import { useUrlTableSearch } from "@/lib/routes/search-state";
import { handleAsyncAction } from "@/lib/ui-action";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const databaseColumns: DataTableColumnDef<DatabaseRow>[] = [
  {
    accessorKey: "name",
    cell: ({ row }) => {
      const db = row.original;

      return (
        <div className="flex items-center gap-2">
          <Database
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground/50"
          />
          <span className="font-mono text-sm font-medium">{db.name}</span>
          <ChevronRight
            aria-hidden="true"
            className="ml-0.5 size-3 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground"
          />
        </div>
      );
    },
    header: ({ column }) => (
      <SortableHeader column={column}>Name</SortableHeader>
    ),
    meta: {
      cellClassName: "relative",
      headerClassName: "pl-3",
    },
  },
  {
    accessorKey: "owner",
    cell: ({ row }) => row.original.owner || "—",
    header: ({ column }) => (
      <SortableHeader column={column}>Owner</SortableHeader>
    ),
    meta: {
      cellClassName: "text-sm text-muted-foreground",
    },
  },
  {
    accessorFn: (row) => `${row.characterSet}\u0000${row.collation}`,
    cell: ({ row }) => (
      <DatabaseEncodingValue
        characterSet={row.original.characterSet}
        className="max-w-[18rem]"
        collation={row.original.collation}
      />
    ),
    header: ({ column }) => (
      <SortableHeader column={column}>Encoding</SortableHeader>
    ),
    id: "encoding",
    meta: {
      cellClassName: "text-sm",
    },
  },
  {
    accessorFn: (row) => (row.isSystemDatabase ? "system" : "user"),
    cell: ({ row }) =>
      row.original.isSystemDatabase ? (
        <Badge variant="outline">System</Badge>
      ) : (
        <Badge variant="secondary">User</Badge>
      ),
    header: ({ column }) => (
      <SortableHeader column={column}>Kind</SortableHeader>
    ),
    id: "kind",
  },
];

const InstanceDatabasesSectionHeader = ({
  count,
}: {
  count: number | null;
}) => (
  <div className="flex min-h-6 items-center gap-2">
    <Database aria-hidden="true" className="size-4 text-muted-foreground" />
    <h2 className="text-sm font-medium tracking-tight text-foreground">
      Databases
    </h2>
    {count === null ? null : (
      <span className="text-(length:--text-caption) text-muted-foreground tabular-nums">
        {count}
      </span>
    )}
  </div>
);

const InstanceOverviewSection = ({
  databases,
  isUnavailable = false,
  navigateToDatabase,
  queryState,
  searchRoute,
  unavailableMessage,
}: {
  databases: DatabaseRow[];
  isUnavailable?: boolean | undefined;
  navigateToDatabase: ReturnType<typeof useDb>["navigateToDatabase"];
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"];
  searchRoute: UrlTableSearchRoute;
  unavailableMessage?: string | undefined;
}) => {
  const [dbFilter, setDbFilter] = useUrlTableSearch(searchRoute);
  const [kindFilters, setKindFilters] = useState<string[]>([]);
  const [encodingFilters, setEncodingFilters] = useState<string[]>([]);
  const [ownerFilters, setOwnerFilters] = useState<string[]>([]);
  const { unavailableReason } = usePermissions();

  const unavailableDescription =
    unavailableReason(Permission.CATALOG_READ, "Browsing databases") ??
    (queryState.status === "error"
      ? "Could not load databases. Refresh to try again."
      : undefined);

  const isUnavailableEmpty =
    (isUnavailable || unavailableDescription !== undefined) &&
    databases.length === 0;

  const isLoading = queryState.isPending;

  const filteredDatabases = filterDatabasesByFacets({
    databases,
    encodingFilters,
    kindFilters,
    ownerFilters,
  });

  const handleClearAll = () => {
    handleAsyncAction(async () => {
      await setDbFilter("");
    })();

    setEncodingFilters([]);

    setKindFilters([]);

    setOwnerFilters([]);
  };

  const databaseFacetFilters = [
    {
      label: "Kind",
      onChange: setKindFilters,
      options: presentDatabaseKindOptions(databases),
      selected: kindFilters,
    },
    {
      label: "Owner",
      onChange: setOwnerFilters,
      options: presentDatabaseOwnerOptions(databases),
      selected: ownerFilters,
    },
    {
      label: "Encoding",
      onChange: setEncodingFilters,
      options: presentDatabaseEncodingOptions(databases),
      selected: encodingFilters,
    },
  ] satisfies DataTableFilterFacet[];

  let databasesContent: React.ReactNode;

  if (isUnavailableEmpty) {
    databasesContent = (
      <EmptyState
        description={
          unavailableDescription ??
          unavailableMessage ??
          "Databases are unavailable while this instance is not connected."
        }
        icon={Database}
        title="Databases unavailable"
      />
    );
  } else if (isLoading) {
    databasesContent = (
      <AsyncSectionState
        emptyState={null}
        hasContent={false}
        isPending={true}
        isRefreshing={false}
        loadingMessage="Loading databases…"
        refreshingMessage="Refreshing databases…"
      >
        {null}
      </AsyncSectionState>
    );
  } else {
    const handleOpenDatabase = (database: DatabaseRow) => {
      navigateToDatabase(database, {
        overridePage: "database.overview",
      });
    };

    databasesContent = (
      <DataTable
        columns={databaseColumns}
        data={filteredDatabases}
        emptyResourceName="databases"
        filterColumn="name"
        filterValue={dbFilter}
        onFilterChange={handleAsyncAction(setDbFilter)}
        onRowClick={handleOpenDatabase}
        tableKey="instance-databases"
        toolbarFilters={
          <DataTableFilterToolbar
            dataSlot="instance-database-filter-bar"
            facets={databaseFacetFilters}
            onClearAll={handleClearAll}
            onSearchChange={handleAsyncAction(setDbFilter)}
            searchPlaceholder="Search databases…"
            searchValue={dbFilter}
          />
        }
      />
    );
  }

  return (
    <section className="mt-3 flex flex-col gap-3">
      <InstanceDatabasesSectionHeader
        count={
          isUnavailableEmpty || isLoading ? null : filteredDatabases.length
        }
      />

      {databasesContent}
    </section>
  );
};

export { InstanceOverviewSection };
