import { AdminSectionError } from "@/components/admin-ops/admin-section-error";
import { SectionCard } from "@/components/console-pages/layout/console-layout";
import { AsyncSectionState } from "@/components/section-feedback/async-section-state";
import { Spinner } from "@/components/ui/feedback/spinner";
import { StatusIndicator } from "@/components/ui/feedback/status-indicator";
import { OverflowTooltip } from "@/components/ui/querylane/overlays/overflow-tooltip";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { useListCatalogSyncStatesQuery } from "@/hooks/api/admin";
import { formatRelativeTimestamp } from "@/lib/admin/ops";
import type { CatalogSyncState } from "@/protogen/querylane/console/v1alpha1/admin_pb";
import { CatalogSyncStatus } from "@/protogen/querylane/console/v1alpha1/catalog_sync_pb";

const EMPTY_CELL = "—";

const SyncStatusCell = ({ status }: { status: CatalogSyncStatus }) => {
  if (status === CatalogSyncStatus.SYNCED) {
    return <StatusIndicator label="Synced" status="connected" />;
  }

  if (status === CatalogSyncStatus.SYNCING) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <Spinner className="size-3.5" />
        Syncing
      </span>
    );
  }

  if (status === CatalogSyncStatus.ERROR) {
    return <StatusIndicator label="Error" status="error" />;
  }

  if (status === CatalogSyncStatus.NEVER_SYNCED) {
    return <StatusIndicator label="Never synced" status="disconnected" />;
  }

  return <StatusIndicator label="Unknown" status="disconnected" />;
};

const CATALOG_SYNC_COLUMNS: DataTableColumnDef<CatalogSyncState>[] = [
  {
    accessorKey: "scope",
    cell: ({ row }) => (
      <OverflowTooltip className="block max-w-80" presentation="identifier">
        {row.original.scope}
      </OverflowTooltip>
    ),
    header: "Scope",
    id: "scope",
  },
  {
    accessorKey: "status",
    cell: ({ row }) => <SyncStatusCell status={row.original.status} />,
    header: "Status",
    id: "status",
  },
  {
    accessorKey: "lastSyncedAt",
    cell: ({ row }) => formatRelativeTimestamp(row.original.lastSyncedAt),
    header: "Last synced",
    id: "lastSyncedAt",
  },
  {
    accessorKey: "updatedAt",
    cell: ({ row }) => formatRelativeTimestamp(row.original.updatedAt),
    header: "Updated",
    id: "updatedAt",
  },
  {
    accessorKey: "syncError",
    cell: ({ row }) =>
      row.original.syncError ? (
        <OverflowTooltip className="block max-w-72" presentation="error">
          {row.original.syncError}
        </OverflowTooltip>
      ) : (
        <span className="text-muted-foreground">{EMPTY_CELL}</span>
      ),
    header: "Error",
    id: "syncError",
  },
];

export const CatalogSyncSection = () => {
  const { data, error, isPending, refetch } = useListCatalogSyncStatesQuery();
  const states = data?.catalogSyncStates ?? [];

  return (
    <SectionCard
      description="Raw catalog sync bookkeeping per cached scope, with unmasked errors. The user-facing console shows a sanitized version of these failures."
      title="Catalog sync"
    >
      {error ? (
        <AdminSectionError
          area="admin-catalog-sync"
          error={error}
          onRetry={refetch}
        />
      ) : (
        <AsyncSectionState
          hasContent={data !== undefined}
          isPending={isPending}
          loadingMessage="Loading catalog sync state…"
        >
          <DataTable
            columns={CATALOG_SYNC_COLUMNS}
            data={states}
            emptyResourceName="catalog sync scopes"
            filterColumn="scope"
            filterPlaceholder="Filter scopes…"
            tableKey="admin-catalog-sync"
          />
        </AsyncSectionState>
      )}
    </SectionCard>
  );
};
