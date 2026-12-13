import { Eye, FolderTree, Table2 } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { catalogObjectKindValue } from "@/components/console-pages/database/overview/catalog-object-kind";
import { presentCatalogObjectKindOptions } from "@/components/console-pages/database/overview/object-facets";
import { CatalogKindBadge } from "@/components/console-pages/layout/catalog-object-badge";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import { DataTableFilterToolbar } from "@/components/ui/tables/data-table/filter-toolbar";
import type { DataTableFilterFacet } from "@/components/ui/tables/data-table/filter-types";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { formatRows } from "@/features/data-explorer/format-rows";
import {
  formatBytes,
  normalizeEstimatedRowCount,
} from "@/lib/resources/format";
import { parseResourceLeafId } from "@/lib/resources/parse";
import {
  type Table,
  Table_TableType,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  type View,
  View_ViewType,
} from "@/protogen/querylane/console/v1alpha1/view_pb";

const NO_OWNER_FILTER_LABEL = "No owner";

const ZERO_ROWS = 0n;

const EM_DASH = "—";

interface SchemaObjectRow {
  comment: string;
  displayName: string;
  isMaterialized: boolean;
  isPopulated: boolean;
  isSystem: boolean;
  kind: "table" | "view";
  owner: string;
  resourceName: string;
  rowCount: bigint;
  sizeBytes: bigint;
  tableType: Table_TableType;
}

function toTableRow(table: Table) {
  return {
    comment: table.comment,
    displayName: table.displayName,
    isMaterialized: false,
    isPopulated: true,
    isSystem: table.isSystemTable,
    kind: "table",
    owner: table.owner,
    resourceName: table.displayName || parseResourceLeafId(table.name),
    rowCount: table.rowCount,
    sizeBytes: table.sizeBytes,
    tableType: table.tableType,
  } satisfies SchemaObjectRow;
}

function toViewRow(view: View) {
  return {
    comment: view.comment,
    displayName: view.displayName,
    isMaterialized: view.viewType === View_ViewType.MATERIALIZED,
    isPopulated: view.isPopulated,
    isSystem: view.isSystemView,
    kind: "view",
    owner: view.owner,
    resourceName: view.displayName || parseResourceLeafId(view.name),
    rowCount: view.rowCount,
    sizeBytes: view.sizeBytes,
    tableType: Table_TableType.UNSPECIFIED,
  } satisfies SchemaObjectRow;
}

const SCHEMA_OBJECT_ICON_CLASS = "size-3.5 shrink-0 text-muted-foreground";

function SchemaObjectIcon({ row }: { row: SchemaObjectRow }) {
  if (row.kind === "view") {
    return <Eye aria-hidden="true" className={SCHEMA_OBJECT_ICON_CLASS} />;
  }

  return row.tableType === Table_TableType.PARTITIONED ? (
    <FolderTree aria-hidden="true" className={SCHEMA_OBJECT_ICON_CLASS} />
  ) : (
    <Table2 aria-hidden="true" className={SCHEMA_OBJECT_ICON_CLASS} />
  );
}

function ObjectNameCell({ row }: { row: SchemaObjectRow }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SchemaObjectIcon row={row} />
      <span className="truncate font-mono text-(length:--text-caption)">
        {row.displayName}
      </span>
    </span>
  );
}

function schemaObjectColumns() {
  return [
    {
      accessorFn: (row) => row.displayName,
      cell: ({ row }) => <ObjectNameCell row={row.original} />,
      filterFn: "includesString",
      header: ({ column }) => (
        <SortableHeader column={column}>Name</SortableHeader>
      ),
      id: "name",
    },
    {
      accessorFn: (row) => row.kind,
      cell: ({ row }) => (
        <CatalogKindBadge
          isMaterialized={row.original.isMaterialized}
          isPopulated={row.original.isPopulated}
          isSystem={row.original.isSystem}
          kind={row.original.kind}
          tableType={row.original.tableType}
        />
      ),
      header: ({ column }) => (
        <SortableHeader column={column}>Kind</SortableHeader>
      ),
      id: "kind",
      meta: { cellClassName: "whitespace-nowrap" },
    },
    {
      accessorFn: (row) => Number(row.sizeBytes),
      cell: ({ row }) => formatBytes(row.original.sizeBytes),
      header: ({ column }) => (
        <SortableHeader className="ml-auto" column={column}>
          Size
        </SortableHeader>
      ),
      id: "size",
      meta: {
        cellClassName: "text-right font-mono text-xs tabular-nums",
        headerClassName: "text-right",
      },
    },
    {
      accessorFn: (row) => Number(row.rowCount),
      cell: ({ row }) =>
        row.original.kind === "view" && row.original.rowCount === ZERO_ROWS
          ? EM_DASH
          : formatRows(normalizeEstimatedRowCount(row.original.rowCount)),
      header: ({ column }) => (
        <SortableHeader className="ml-auto" column={column}>
          Rows
        </SortableHeader>
      ),
      id: "rows",
      meta: {
        cellClassName: "text-right font-mono text-xs tabular-nums",
        headerClassName: "text-right",
      },
    },
    {
      accessorFn: (row) => row.owner,
      cell: ({ row }) =>
        row.original.owner ? (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.owner}
          </span>
        ) : (
          <span className="text-muted-foreground">{EM_DASH}</span>
        ),
      header: ({ column }) => (
        <SortableHeader column={column}>Owner</SortableHeader>
      ),
      id: "owner",
      meta: { cellClassName: "whitespace-nowrap" },
    },
    {
      accessorFn: (row) => row.comment,
      cell: ({ row }) =>
        row.original.comment ? (
          <span className="block truncate text-xs text-muted-foreground">
            {row.original.comment}
          </span>
        ) : (
          <span className="text-muted-foreground">{EM_DASH}</span>
        ),
      header: ({ column }) => (
        <SortableHeader column={column}>Comment</SortableHeader>
      ),
      id: "comment",
      meta: { cellClassName: "max-w-[20rem] truncate" },
    },
  ] satisfies DataTableColumnDef<SchemaObjectRow>[];
}

function presentKindOptions(rows: SchemaObjectRow[]) {
  return presentCatalogObjectKindOptions(rows);
}

function ownerFilterLabel(owner: string) {
  return owner || NO_OWNER_FILTER_LABEL;
}

function presentOwnerOptions(rows: SchemaObjectRow[]) {
  return [...new Set(rows.map((row) => row.owner))]
    .toSorted((left, right) =>
      ownerFilterLabel(left).localeCompare(ownerFilterLabel(right))
    )
    .map((owner) => ({ label: ownerFilterLabel(owner), value: owner }));
}

function filterSchemaObjectRows({
  kindFilters,
  ownerFilters,
  rows,
}: {
  kindFilters: string[];
  ownerFilters: string[];
  rows: SchemaObjectRow[];
}) {
  const selectedKinds = new Set(kindFilters);
  const selectedOwners = new Set(ownerFilters);

  return rows.filter(
    (row) =>
      (selectedKinds.size === 0 ||
        selectedKinds.has(catalogObjectKindValue(row))) &&
      (selectedOwners.size === 0 || selectedOwners.has(row.owner))
  );
}

function SchemaObjectsTable({
  onSelectTable,
  onSelectView,
  tables,
  views,
}: {
  onSelectTable: (name: string) => void;
  onSelectView: (name: string) => void;
  tables: Table[];
  views: View[];
}) {
  const [kindFilters, setKindFilters] = useState<string[]>([]);
  const [ownerFilters, setOwnerFilters] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const rows = [
    ...tables.map((value) => toTableRow(value)),
    ...views.map((value) => toViewRow(value)),
  ];

  const visibleRows = filterSchemaObjectRows({
    kindFilters,
    ownerFilters,
    rows,
  });

  const facets = [
    {
      label: "Kind",
      onChange: setKindFilters,
      options: presentKindOptions(rows),
      selected: kindFilters,
    },
    {
      label: "Owner",
      onChange: setOwnerFilters,
      options: presentOwnerOptions(rows),
      selected: ownerFilters,
    },
  ] satisfies DataTableFilterFacet[];

  function handleClearAll() {
    setSearch("");

    setKindFilters([]);

    setOwnerFilters([]);
  }

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        columns={schemaObjectColumns()}
        data={visibleRows}
        emptyResourceName="objects"
        filterColumn="name"
        filterValue={deferredSearch}
        initialSorting={[{ desc: true, id: "size" }]}
        onFilterChange={setSearch}
        onRowClick={(row) => {
          if (row.kind === "table") {
            onSelectTable(row.resourceName);
          } else {
            onSelectView(row.resourceName);
          }
        }}
        tableKey="schema-objects"
        toolbarFilters={
          <DataTableFilterToolbar
            dataSlot="schema-object-filter-bar"
            facets={facets}
            onClearAll={handleClearAll}
            onSearchChange={setSearch}
            searchPlaceholder="Search objects…"
            searchValue={search}
          />
        }
      />
    </div>
  );
}

export { SchemaObjectsTable };
