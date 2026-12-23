import { Crown } from "lucide-react";
import { useState } from "react";
import {
  ContentHead,
  GrantsEmptyState,
} from "@/components/console-pages/role/grants/drilldown-chrome";
import {
  grantObjectTypeFilterToken,
  slugForObjectType,
} from "@/components/console-pages/role/grants/model/object-kind-filters";
import {
  GRANT_OBJECT_META,
  getObjectTypeLabel,
} from "@/components/console-pages/role/grants/model/object-meta";
import {
  OWNED_TYPE_ORDER,
  ownedObjectName,
} from "@/components/console-pages/role/grants/model/owned-objects";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type {
  RoleGrantsTableFilter,
  RoleGrantsTableSlice,
  SetRoleGrantsTableFilter,
} from "@/components/console-pages/role/grants/model/role-grants-table-filter";
import { selectRoleGrantsTableSlice } from "@/components/console-pages/role/grants/model/role-grants-table-filter";
import {
  CleanupCard,
  FutureOwnedNote,
  ImplicitTag,
} from "@/components/console-pages/role/grants/ownership-hints";
import {
  GrantObjectKindBadge,
  KindFilteredTable,
  RoleGrantsTableStatus,
} from "@/components/console-pages/role/grants/role-grants-object-table";
import { CountPill } from "@/components/console-pages/role/grants/role-grants-pills";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { SortableHeader } from "@/components/ui/tables/data-table/sort-header";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { SERVER_FILTER_DEBOUNCE_MS } from "@/lib/domain/aip-filter";
import { buildOwnedFilter } from "@/lib/domain/role-filter";
import type { RoleKind } from "@/lib/roles/kinds";
import { isNonEmptyString } from "@/lib/value-guards";
import type { OwnedObject } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const getOwnedObjectKind = (object: OwnedObject) => object.objectType;

const OwnedObjectCell = ({ object }: { object: OwnedObject }) => {
  const meta =
    GRANT_OBJECT_META[object.objectType] ??
    GRANT_OBJECT_META[GrantObjectType.UNSPECIFIED];

  const showSchema =
    Boolean(object.schemaName) &&
    object.objectType !== GrantObjectType.SCHEMA &&
    object.objectType !== GrantObjectType.DATABASE;

  return (
    <span className="flex items-center gap-2">
      <meta.icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="font-mono text-(length:--text-label-lg)">
        {showSchema ? (
          <span className="text-muted-foreground">{object.schemaName}.</span>
        ) : null}
        <span className="text-foreground">{ownedObjectName(object)}</span>
      </span>
    </span>
  );
};

const ownedTableFilter = (activeKind: string, search: string) => {
  const activeObjectType = OWNED_TYPE_ORDER.find(
    (type) => slugForObjectType(type) === activeKind
  );

  const filter = buildOwnedFilter({
    objectType:
      activeObjectType === undefined
        ? undefined
        : grantObjectTypeFilterToken(activeObjectType),
    search,
  });

  return isNonEmptyString(filter)
    ? ({ filter, source: "owned" } satisfies RoleGrantsTableFilter)
    : null;
};

const ownedColumns: DataTableColumnDef<OwnedObject>[] = [
  {
    accessorFn: (object) => ownedObjectName(object),
    cell: ({ row }) => <OwnedObjectCell object={row.original} />,
    filterFn: "includesString",
    header: ({ column }) => (
      <SortableHeader column={column}>Object</SortableHeader>
    ),
    id: "object",
  },
  {
    accessorFn: (object) => getObjectTypeLabel(object.objectType),
    cell: ({ row }) => <GrantObjectKindBadge type={row.original.objectType} />,
    header: ({ column }) => (
      <SortableHeader column={column}>Kind</SortableHeader>
    ),
    id: "kind",
    meta: { cellClassName: "whitespace-nowrap" },
  },
];

const OwnedObjectsTable = ({
  facetObjects,
  objects,
  onTableFilterChange,
  partial,
  tableSlice,
}: {
  facetObjects: OwnedObject[];
  objects: OwnedObject[];
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  partial: boolean;
  tableSlice?: RoleGrantsTableSlice | undefined;
}) => {
  const [activeKind, setActiveKind] = useState("all");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SERVER_FILTER_DEBOUNCE_MS);
  const filter = ownedTableFilter(activeKind, debouncedSearch)?.filter;

  const handleKindChange = (nextKind: string) => {
    setActiveKind(nextKind);

    onTableFilterChange?.(ownedTableFilter(nextKind, search));
  };

  const handleSearchChange = (nextSearch: string) => {
    setSearch(nextSearch);

    onTableFilterChange?.(ownedTableFilter(activeKind, nextSearch));
  };

  const handleClearAll = () => {
    setActiveKind("all");

    setSearch("");

    onTableFilterChange?.(null);
  };

  const serverSlice = selectRoleGrantsTableSlice(tableSlice, "owned", filter);
  const tableObjects = serverSlice?.ownedObjects ?? objects;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5 px-0.5">
        <span className="text-sm font-semibold text-foreground">
          Owned objects
        </span>
        <CountPill partial={partial} value={objects.length} />
      </div>
      <RoleGrantsTableStatus
        error={serverSlice?.error ?? null}
        isPending={serverSlice?.isPending ?? false}
        partial={serverSlice?.partial ?? false}
      >
        <KindFilteredTable
          activeKind={activeKind}
          columns={ownedColumns}
          data={tableObjects}
          facetData={facetObjects}
          filterColumnId="object"
          initialSorting={[{ desc: false, id: "object" }]}
          kindOf={getOwnedObjectKind}
          onClearAll={handleClearAll}
          onKindChange={handleKindChange}
          onSearchChange={handleSearchChange}
          search={search}
          searchPlaceholder="Search owned objects…"
          tableKey="role-owned-objects"
          typeOrder={OWNED_TYPE_ORDER}
        />
      </RoleGrantsTableStatus>
    </section>
  );
};

const OwnsDescription = ({
  databaseName,
  isEmpty,
  isSuper,
  partial,
  roleName,
}: {
  databaseName: string | undefined;
  isEmpty: boolean;
  isSuper: boolean;
  partial: boolean;
  roleName: string;
}) => {
  if (isSuper) {
    return "Superuser bypasses ownership checks anyway; the list below is informational.";
  }

  if (isEmpty && partial) {
    return "No owned objects are shown in the available results.";
  }

  if (isEmpty) {
    return (
      <>
        <span className="font-mono text-foreground/80">{roleName}</span>{" "}
        doesn&apos;t own any objects in{" "}
        <span className="font-mono text-foreground/80">{databaseName}</span>{" "}
        today. Ownership still matters: anything this role creates becomes owned
        by it.
      </>
    );
  }

  return (
    <>
      <span className="font-mono text-foreground/80">{roleName}</span> created
      or was assigned ownership of these objects. As owner, it implicitly holds
      every privilege on each, none of which appears in the direct grants.
    </>
  );
};

const schemasWithCreateGrant = (directGrants: GrantedObject[]) =>
  directGrants.flatMap((object) => {
    const canCreate = object.privileges.some(
      (privilege) => privilege.name === "CREATE"
    );

    return object.objectType === GrantObjectType.SCHEMA && canCreate
      ? [object.schemaName || object.objectName]
      : [];
  });

const OwnedObjectsContent = ({
  databaseName,
  isEmpty,
  onTableFilterChange,
  ownedObjects,
  partial,
  tableSlice,
}: {
  databaseName: string | undefined;
  isEmpty: boolean;
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  ownedObjects: OwnedObject[];
  partial: boolean;
  tableSlice?: RoleGrantsTableSlice | undefined;
}) => {
  if (!isEmpty) {
    return (
      <OwnedObjectsTable
        facetObjects={ownedObjects}
        objects={ownedObjects}
        onTableFilterChange={onTableFilterChange}
        partial={partial}
        tableSlice={tableSlice}
      />
    );
  }

  return (
    <GrantsEmptyState
      title={partial ? "Owned object results are incomplete" : undefined}
    >
      {partial ? (
        "No owned objects are shown in the available results."
      ) : (
        <>
          No owned objects in{" "}
          <span className="font-mono text-foreground/80">{databaseName}</span>.
        </>
      )}
    </GrantsEmptyState>
  );
};

const OwnsGrantsView = ({
  databaseName,
  directGrants,
  kind,
  onTableFilterChange,
  ownedObjects,
  partial,
  roleName,
  tableSlice,
}: {
  databaseName: string | undefined;
  directGrants: GrantedObject[];
  kind: RoleKind;
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  ownedObjects: OwnedObject[];
  partial: boolean;
  roleName: string;
  tableSlice?: RoleGrantsTableSlice | undefined;
}) => {
  const isSuper = kind === "super";
  const isEmpty = ownedObjects.length === 0;
  const createInSchemas = schemasWithCreateGrant(directGrants);

  return (
    <div className="flex flex-col">
      <ContentHead
        count={isEmpty ? undefined : ownedObjects.length}
        countUnit="object"
        icon={Crown}
        iconClassName="text-warning-500 dark:text-warning-400"
        partial={partial}
        title="Owns"
      >
        <ImplicitTag />
      </ContentHead>
      <p className="-mt-1 max-w-[680px] pb-5 text-sm leading-relaxed text-muted-foreground">
        <OwnsDescription
          databaseName={databaseName}
          isEmpty={isEmpty}
          isSuper={isSuper}
          partial={partial}
          roleName={roleName}
        />
      </p>

      <div className="flex flex-col gap-7">
        {createInSchemas.length > 0 ? (
          <FutureOwnedNote roleName={roleName} schemas={createInSchemas} />
        ) : null}

        <OwnedObjectsContent
          databaseName={databaseName}
          isEmpty={isEmpty}
          onTableFilterChange={onTableFilterChange}
          ownedObjects={ownedObjects}
          partial={partial}
          tableSlice={tableSlice}
        />

        {isEmpty || isSuper ? null : (
          <CleanupCard
            count={ownedObjects.length}
            partial={partial}
            roleName={roleName}
          />
        )}
      </div>
    </div>
  );
};

export { OwnsGrantsView };
