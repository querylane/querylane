import type { RowData, SortingState } from "@tanstack/react-table";
import type { ReactNode } from "react";
import { useDeferredValue } from "react";
import { grantorSummary } from "@/components/console-pages/role/grants/model/grantors";
import { slugForObjectType } from "@/components/console-pages/role/grants/model/object-kind-filters";
import {
  GRANT_OBJECT_META,
  getObjectTypeLabel,
  RELATION_TYPES,
} from "@/components/console-pages/role/grants/model/object-meta";
import { columnsFor } from "@/components/console-pages/role/grants/model/privilege-density";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { objectDisplayName } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { HeldPillStrip } from "@/components/console-pages/role/grants/role-grants-pills";
import { Badge } from "@/components/ui/querylane/content/badge";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import { DataTableFilterToolbar } from "@/components/ui/tables/data-table/filter-toolbar";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const getGrantObjectKind = (object: GrantedObject) => object.objectType;

const GRANT_TYPE_ORDER: GrantObjectType[] = [
  GrantObjectType.DATABASE,
  GrantObjectType.SCHEMA,
  GrantObjectType.TABLE,
  GrantObjectType.VIEW,
  GrantObjectType.MATERIALIZED_VIEW,
  GrantObjectType.SEQUENCE,
  GrantObjectType.FOREIGN_TABLE,
  GrantObjectType.FUNCTION,
  GrantObjectType.LARGE_OBJECT,
];

const EM_DASH = "—";

const RoleGrantsTableStatus = ({
  children,
  error,
  isPending,
  partial,
}: {
  children: ReactNode;
  error: unknown;
  isPending: boolean;
  partial: boolean;
}) => {
  const hasError = Boolean(error);

  return (
    <>
      {isPending ? (
        <output className="block text-sm text-muted-foreground">
          Loading results…
        </output>
      ) : null}
      {hasError ? (
        <p className="text-sm text-destructive" role="alert">
          Could not load filtered results.
        </p>
      ) : null}
      {children}
      {partial ? (
        <p className="pt-2 text-xs text-muted-foreground">
          Showing the first 1,000 matching rows. Refine the filters to narrow
          the results.
        </p>
      ) : null}
    </>
  );
};

const ObjectNameCell = ({ object }: { object: GrantedObject }) => {
  const showSchema =
    RELATION_TYPES.has(object.objectType) && Boolean(object.schemaName);

  const meta =
    GRANT_OBJECT_META[object.objectType] ??
    GRANT_OBJECT_META[GrantObjectType.UNSPECIFIED];

  return (
    <span className="flex items-center gap-2">
      <meta.icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="font-mono text-(length:--text-caption) text-foreground">
        {showSchema ? (
          <>
            <span className="text-muted-foreground">{object.schemaName}.</span>
            {object.objectName}
          </>
        ) : (
          objectDisplayName(object)
        )}
      </span>
    </span>
  );
};

const GrantObjectKindBadge = ({ type }: { type: GrantObjectType }) => {
  const meta =
    GRANT_OBJECT_META[type] ?? GRANT_OBJECT_META[GrantObjectType.UNSPECIFIED];

  return (
    <Badge presentation="grant" variant="secondary">
      <meta.icon className="size-3" />
      {getObjectTypeLabel(type)}
    </Badge>
  );
};

const GrantorCell = ({ object }: { object: GrantedObject }) => {
  const grantor = grantorSummary(object.grantors);

  if (!grantor) {
    return <span className="text-muted-foreground">{EM_DASH}</span>;
  }

  return (
    <span
      className="font-mono text-(length:--text-label-lg) text-muted-foreground"
      title={grantor.title}
    >
      {grantor.text}
    </span>
  );
};

const KindFilteredTable = <T extends RowData>({
  activeKind,
  columns,
  data,
  facetData = data,
  filterColumnId,
  initialSorting,
  kindOf,
  onClearAll,
  onKindChange,
  onSearchChange,
  search,
  searchPlaceholder,
  tableKey,
  typeOrder,
}: {
  activeKind: string;
  columns: DataTableColumnDef<T>[];
  data: T[];
  facetData?: T[];
  filterColumnId: string;
  initialSorting: SortingState;
  kindOf: (row: T) => GrantObjectType;
  onClearAll?: (() => void) | undefined;
  onKindChange: (slug: string) => void;
  onSearchChange: (value: string) => void;
  search: string;
  searchPlaceholder: string;
  tableKey: string;
  typeOrder: GrantObjectType[];
}) => {
  const deferredSearch = useDeferredValue(search);

  const presentKinds = typeOrder.filter((type) =>
    facetData.some((row) => kindOf(row) === type)
  );

  const filtered =
    activeKind === "all"
      ? data
      : data.filter((row) => slugForObjectType(kindOf(row)) === activeKind);

  const kindOptions = presentKinds.flatMap((type) => {
    const slug = slugForObjectType(type);

    return slug ? [{ label: getObjectTypeLabel(type), value: slug }] : [];
  });

  const handleClearFilters = () => {
    if (onClearAll) {
      onClearAll();

      return;
    }

    onKindChange("all");

    onSearchChange("");
  };

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        columns={columns}
        data={filtered}
        emptyResourceName="objects"
        filterColumn={filterColumnId}
        filterValue={deferredSearch}
        initialSorting={initialSorting}
        onFilterChange={onSearchChange}
        tableKey={tableKey}
        toolbarFilters={
          <DataTableFilterToolbar
            dataSlot="role-grants-filter-bar"
            facets={[
              {
                label: "Kind",
                onChange: (values) => {
                  onKindChange(values.at(-1) ?? "all");
                },
                options: kindOptions,
                selected: activeKind === "all" ? [] : [activeKind],
                singleSelect: true,
              },
            ]}
            onClearAll={handleClearFilters}
            onSearchChange={onSearchChange}
            searchPlaceholder={searchPlaceholder}
            searchValue={search}
          />
        }
      />
    </div>
  );
};

const grantedColumns: DataTableColumnDef<GrantedObject>[] = [
  {
    accessorFn: (row) => objectDisplayName(row),
    cell: ({ row }) => <ObjectNameCell object={row.original} />,
    filterFn: "includesString",
    header: ({ column }) => (
      <SortableHeader column={column}>Object</SortableHeader>
    ),
    id: "object",
  },
  {
    accessorFn: (row) => getObjectTypeLabel(row.objectType),
    cell: ({ row }) => <GrantObjectKindBadge type={row.original.objectType} />,
    header: ({ column }) => (
      <SortableHeader column={column}>Kind</SortableHeader>
    ),
    id: "kind",
    meta: { cellClassName: "whitespace-nowrap" },
  },
  {
    accessorFn: (row) => grantorSummary(row.grantors)?.text ?? "",
    cell: ({ row }) => <GrantorCell object={row.original} />,
    header: ({ column }) => (
      <SortableHeader column={column}>Granted by</SortableHeader>
    ),
    id: "grantor",
    meta: { cellClassName: "whitespace-nowrap" },
  },
  {
    cell: ({ row }) => (
      <HeldPillStrip
        columns={columnsFor(row.original.objectType, [row.original])}
        object={row.original}
      />
    ),
    enableSorting: false,
    header: "Privileges",
    id: "privileges",
    meta: { cellClassName: "text-right", headerClassName: "text-right" },
  },
];

const GrantedObjectsTable = ({
  activeKind,
  facetObjects,
  objects,
  onClearAll,
  onKindChange,
  onSearchChange,
  search,
}: {
  activeKind: string;
  facetObjects?: GrantedObject[];
  objects: GrantedObject[];
  onClearAll?: (() => void) | undefined;
  onKindChange: (slug: string) => void;
  onSearchChange: (value: string) => void;
  search: string;
}) => (
  <KindFilteredTable
    activeKind={activeKind}
    columns={grantedColumns}
    data={objects}
    {...(facetObjects ? { facetData: facetObjects } : {})}
    filterColumnId="object"
    initialSorting={[{ desc: false, id: "object" }]}
    kindOf={getGrantObjectKind}
    onClearAll={onClearAll}
    onKindChange={onKindChange}
    onSearchChange={onSearchChange}
    search={search}
    searchPlaceholder="Search objects…"
    tableKey="role-grants-objects"
    typeOrder={GRANT_TYPE_ORDER}
  />
);

export {
  GrantedObjectsTable,
  GrantObjectKindBadge,
  KindFilteredTable,
  RoleGrantsTableStatus,
};
