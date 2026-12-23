"use client";

import { Globe } from "lucide-react";
import { useState } from "react";
import {
  ContentHead,
  GrantsEmptyState,
} from "@/components/console-pages/role/grants/drilldown-chrome";
import { grantObjectTypeFilterTokenForSlug } from "@/components/console-pages/role/grants/model/object-kind-filters";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import type {
  RoleGrantsTableFilter,
  RoleGrantsTableSlice,
  SetRoleGrantsTableFilter,
} from "@/components/console-pages/role/grants/model/role-grants-table-filter";
import { selectRoleGrantsTableSlice } from "@/components/console-pages/role/grants/model/role-grants-table-filter";
import {
  GrantedObjectsTable,
  RoleGrantsTableStatus,
} from "@/components/console-pages/role/grants/role-grants-object-table";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { SERVER_FILTER_DEBOUNCE_MS } from "@/lib/domain/aip-filter";
import { buildGrantFilter } from "@/lib/domain/role-filter";
import { isNonEmptyString } from "@/lib/value-guards";

const publicTableFilter = (activeKind: string, search: string) => {
  const filter = buildGrantFilter({
    objectType: grantObjectTypeFilterTokenForSlug(activeKind),
    search,
  });

  return isNonEmptyString(filter)
    ? ({ filter, source: "public" } satisfies RoleGrantsTableFilter)
    : null;
};

const usePublicGrantTableState = ({
  onTableFilterChange,
  tableSlice,
}: {
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  tableSlice?: RoleGrantsTableSlice | undefined;
}) => {
  const [activeKind, setActiveKind] = useState("all");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SERVER_FILTER_DEBOUNCE_MS);
  const filter = publicTableFilter(activeKind, debouncedSearch)?.filter;

  const handleKindChange = (nextKind: string) => {
    setActiveKind(nextKind);

    setSearch("");

    onTableFilterChange?.(publicTableFilter(nextKind, ""));
  };

  const handleSearchChange = (nextSearch: string) => {
    setSearch(nextSearch);

    onTableFilterChange?.(publicTableFilter(activeKind, nextSearch));
  };

  const serverSlice = selectRoleGrantsTableSlice(tableSlice, "public", filter);

  return {
    activeKind,
    handleKindChange,
    handleSearchChange,
    search,
    serverSlice,
  };
};

const PublicDrillView = ({
  objects,
  onTableFilterChange,
  partial,
  tableSlice,
}: {
  objects: GrantedObject[];
  onTableFilterChange?: SetRoleGrantsTableFilter | undefined;
  partial: boolean;
  tableSlice?: RoleGrantsTableSlice | undefined;
}) => {
  const {
    activeKind,
    handleKindChange,
    handleSearchChange,
    search,
    serverSlice,
  } = usePublicGrantTableState({ onTableFilterChange, tableSlice });

  const tableObjects = serverSlice?.grantObjects ?? objects;

  const handleClearPublicFilters = () => {
    handleKindChange("all");
  };

  return (
    <div className="flex flex-col">
      <ContentHead
        count={objects.length}
        icon={Globe}
        iconClassName="text-reference-600 dark:text-reference-400"
        partial={partial}
        title="Granted to PUBLIC"
      />
      <div className="-mt-3.5 pb-3.5 text-xs text-muted-foreground">
        Granted to every role in this database, including this one. Not unique
        to this role.
      </div>
      {objects.length === 0 ? (
        <GrantsEmptyState
          title={partial ? "PUBLIC grant results are incomplete" : undefined}
        >
          {partial ? (
            "No PUBLIC grants are shown in the available results."
          ) : (
            <>
              No grants to{" "}
              <span className="font-mono text-foreground/80">PUBLIC</span> are
              visible from this role.
            </>
          )}
        </GrantsEmptyState>
      ) : (
        <RoleGrantsTableStatus
          error={serverSlice?.error ?? null}
          isPending={serverSlice?.isPending ?? false}
          partial={serverSlice?.partial ?? false}
        >
          <GrantedObjectsTable
            activeKind={activeKind}
            facetObjects={objects}
            objects={tableObjects}
            onClearAll={handleClearPublicFilters}
            onKindChange={handleKindChange}
            onSearchChange={handleSearchChange}
            search={search}
          />
        </RoleGrantsTableStatus>
      )}
    </div>
  );
};

export { PublicDrillView };
