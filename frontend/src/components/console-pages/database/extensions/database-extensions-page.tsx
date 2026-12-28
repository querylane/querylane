import { cn } from "cn";
import { PackageOpen } from "lucide-react";
import type { MouseEvent } from "react";
import { useState } from "react";
import {
  extensionCategoryOptions,
  filterPresentedExtensions,
} from "@/components/console-pages/database/extensions/database-extensions-filters";
import { ExtensionDrawer } from "@/components/console-pages/database/extensions/extension-drawer";
import type { PresentedExtension } from "@/components/console-pages/database/extensions/extension-presentation";
import { presentExtensions } from "@/components/console-pages/database/extensions/extension-presentation";
import type { ExtensionStatusFilter } from "@/components/console-pages/database/extensions/extension-status";
import { LedgerToolbar } from "@/components/console-pages/database/extensions/ledger-toolbar";
import {
  PageHeader,
  ResourcePageState,
} from "@/components/console-pages/layout/console-layout";
import { ListCells } from "@/components/list-view/list-cells";
import { ListSortHeader } from "@/components/list-view/list-sort-header";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { Button } from "@/components/ui/querylane/buttons/button";
import {
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/querylane/tables/cells";
import {
  Table,
  TableBody,
  TableHeader,
} from "@/components/ui/querylane/tables/table";
import {
  extensionsForDatabaseQueryInput,
  useListAllExtensionsQuery,
} from "@/hooks/api/extension";
import type { ListColumnOption } from "@/lib/lists/column-options";
import { useListColumnSelection, useListSorting } from "@/lib/lists/columns";
import { listSortDirection } from "@/lib/lists/layout";
import { sortListRows } from "@/lib/lists/sort";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import { useUrlTableSearch } from "@/lib/routes/search-state";
import { handleAsyncAction } from "@/lib/ui-action";

const EMPTY_VALUE = "—";

const EXTENSION_COLUMNS = [
  { id: "name", label: "Name", required: true },
  { id: "status", label: "Status" },
  { id: "version", label: "Version" },
  { id: "category", label: "Category" },
  { id: "description", label: "Description" },
] satisfies ListColumnOption[];

const StatusCell = ({ extension }: { extension: PresentedExtension }) => {
  const installed = extension.statusFilter === "installed";

  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className={cn(
          "size-2 rounded-full",
          installed ? "bg-success" : "bg-muted-foreground/30"
        )}
      />
      <span
        className={cn(
          "text-xs",
          installed
            ? "font-medium text-positive-700 dark:text-positive-300"
            : "text-muted-foreground"
        )}
      >
        {extension.statusLabel}
      </span>
    </span>
  );
};

const LedgerRow = ({
  extension,
  order,
  isSelected,
  onSelect,
}: {
  extension: PresentedExtension;
  order: readonly string[];
  isSelected: boolean;
  onSelect: (key: string) => void;
}) => {
  const installed = extension.statusFilter === "installed";

  const handleSelectExtension = () => {
    onSelect(extension.key);
  };

  const handleExtensionButtonClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    onSelect(extension.key);
  };

  return (
    <TableRow
      className="cursor-pointer"
      onClick={handleSelectExtension}
      presentation={installed ? "extension-installed" : "extension-available"}
    >
      <ListCells
        cells={{
          name: (
            <TableCell>
              <Button
                aria-expanded={isSelected}
                aria-haspopup="dialog"
                className="h-auto min-h-0 justify-start whitespace-normal"
                onClick={handleExtensionButtonClick}
                presentation="extension"
                size="xs"
                type="button"
                variant="ghost"
              >
                {extension.displayName}
              </Button>
            </TableCell>
          ),
          status: (
            <TableCell>
              <StatusCell extension={extension} />
            </TableCell>
          ),
          version: (
            <TableCell presentation="numeric-muted">
              {extension.versionLabel}
            </TableCell>
          ),
          category: (
            <TableCell presentation="muted-small">
              {extension.category ?? EMPTY_VALUE}
            </TableCell>
          ),
          description: (
            <TableCell className="max-w-md" presentation="description">
              {extension.description}
            </TableCell>
          ),
        }}
        order={order}
      />
    </TableRow>
  );
};

const ExtensionsLedger = ({
  extensions,
  searchRoute,
}: {
  extensions: PresentedExtension[];
  searchRoute: UrlTableSearchRoute;
}) => {
  const columnSelection = useListColumnSelection(
    "database-extensions",
    EXTENSION_COLUMNS
  );

  const sortState = useListSorting(
    "database-extensions",
    EXTENSION_COLUMNS.map((column) => column.id)
  );

  const [search, setSearch] = useUrlTableSearch(searchRoute);
  const [status, setStatus] = useState<ExtensionStatusFilter>("All");
  const [category, setCategory] = useState("All");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const categoryOptions = extensionCategoryOptions(extensions);

  const filtered = sortListRows(
    filterPresentedExtensions(extensions, {
      category,
      search,
      status,
    }),
    sortState.sorting,
    {
      name: (row) => row.displayName,
      status: (row) => row.statusFilter,
      version: (row) => row.versionLabel,
      category: (row) => row.category,
      description: (row) => row.description,
    }
  );

  const selected = extensions.find(
    (extension) => extension.key === selectedKey
  );

  const handleToggleExtension = (key: string) => {
    setSelectedKey((currentKey) => (currentKey === key ? null : key));
  };

  const handleCloseExtension = () => {
    setSelectedKey(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <LedgerToolbar
        category={category}
        categoryOptions={categoryOptions}
        extensions={extensions}
        filteredCount={filtered.length}
        onCategoryChange={setCategory}
        onSearchChange={handleAsyncAction(setSearch)}
        onStatusChange={setStatus}
        search={search}
        status={status}
      />
      {filtered.length === 0 ? (
        <EmptyState
          description="Try a different search or filter."
          icon={PackageOpen}
          title="No extensions match"
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow presentation="inspector">
                {columnSelection.visibleIds.map((id) => (
                  <TableHead
                    aria-label={
                      EXTENSION_COLUMNS.find((column) => column.id === id)
                        ?.label
                    }
                    aria-sort={listSortDirection(id, sortState.sorting)}
                    key={id}
                  >
                    <ListSortHeader
                      id={id}
                      label={
                        EXTENSION_COLUMNS.find((column) => column.id === id)
                          ?.label ?? id
                      }
                      {...sortState}
                    />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((extension) => (
                <LedgerRow
                  extension={extension}
                  isSelected={extension.key === selectedKey}
                  key={extension.key}
                  onSelect={handleToggleExtension}
                  order={columnSelection.visibleIds}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <ExtensionDrawer extension={selected} onClose={handleCloseExtension} />
    </div>
  );
};

const NoExtensionsState = () => (
  <EmptyState
    description="The connected database did not report any available PostgreSQL extensions."
    icon={PackageOpen}
    title="No extensions found"
  />
);

const BackendDatabaseExtensionsPage = ({
  databaseId,
  instanceId,
  searchRoute,
}: {
  databaseId: string;
  instanceId: string;
  searchRoute: UrlTableSearchRoute;
}) => {
  const input = extensionsForDatabaseQueryInput({ databaseId, instanceId });

  const extensionsQuery = useListAllExtensionsQuery(input, {
    enabled: Boolean(instanceId && databaseId),
    refetchOnWindowFocus: false,
  });

  const extensions = presentExtensions(extensionsQuery.data?.extensions ?? []);
  const hasData = extensionsQuery.data !== undefined;

  return (
    <ResourcePageState
      area="console.database.extensions"
      error={extensionsQuery.error}
      hasData={hasData}
      loading={extensionsQuery.isPending}
      retry={extensionsQuery.refetch}
      title="Loading extensions"
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          description="Extensions are installed per database. Available means the server exposes the extension files, but this database has not installed it."
          eyebrow="Database"
          title="Extensions"
        />
        {extensions.length === 0 ? (
          <NoExtensionsState />
        ) : (
          <ExtensionsLedger extensions={extensions} searchRoute={searchRoute} />
        )}
      </div>
    </ResourcePageState>
  );
};

export { BackendDatabaseExtensionsPage };
