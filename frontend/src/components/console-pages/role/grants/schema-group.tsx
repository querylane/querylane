"use client";

import { cn } from "cn";
import { ChevronRight, FolderTree, Search } from "lucide-react";
import { useReducer } from "react";
import { ObjectRow } from "@/components/console-pages/role/grants/grant-object-row";
import { dominantGrantor } from "@/components/console-pages/role/grants/model/grantors";
import {
  AUTO_EXPAND_THRESHOLD,
  MAX_SAMPLE_ROWS,
} from "@/components/console-pages/role/grants/model/group-options";
import { TYPE_UNIT } from "@/components/console-pages/role/grants/model/object-meta";
import { densityCounts } from "@/components/console-pages/role/grants/model/privilege-density";
import { privAbbr } from "@/components/console-pages/role/grants/model/privilege-labels";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { objectMatchesFilters } from "@/components/console-pages/role/grants/model/role-grants-shared";
import {
  DensityStrip,
  FilterChip,
} from "@/components/console-pages/role/grants/role-grants-pills";
import { SearchEmptyState } from "@/components/section-feedback/search-empty-state";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Input } from "@/components/ui/querylane/forms/input";
import { isNonEmptyString } from "@/lib/value-guards";
import type { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const SchemaFilterBar = ({
  columns,
  counts,
  filterActive,
  grantOnly,
  matchCount,
  onClear,
  onToggleGrant,
  onTogglePriv,
  privFilter,
  schema,
  search,
  setSearch,
  total,
  unit,
}: {
  columns: string[];
  counts: Record<string, number>;
  filterActive: boolean;
  grantOnly: boolean;
  matchCount: number;
  onClear: () => void;
  onToggleGrant: () => void;
  onTogglePriv: (name: string) => void;
  privFilter: Record<string, boolean>;
  schema: string;
  search: string;
  setSearch: (value: string) => void;
  total: number;
  unit: string;
}) => {
  const handleSearchChange = (value: string) => {
    setSearch(value);
  };

  return (
    <div className="mb-1 flex flex-col gap-1.5 border-b border-border px-1.5 pt-1.5 pb-2">
      <div className="relative w-full max-w-sm">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          aria-label={`Filter ${unit}s in ${schema}`}
          className="h-7"
          name={`grant-filter-${schema}`}
          onValueChange={handleSearchChange}
          placeholder={`Filter ${total.toLocaleString()} ${unit}s in ${schema}…`}
          presentation="identifier-search"
          value={search}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {columns.map((name) => {
          if ((counts[name] ?? 0) === 0) {
            return null;
          }

          const handleTogglePrivilege = () => {
            onTogglePriv(name);
          };

          return (
            <FilterChip
              active={Boolean(privFilter[name])}
              key={name}
              label={privAbbr(name)}
              onToggle={handleTogglePrivilege}
            />
          );
        })}
        <FilterChip
          active={grantOnly}
          label="+ grant"
          onToggle={onToggleGrant}
        />
        {filterActive ? (
          <Button
            className="h-[22px]"
            onClick={onClear}
            presentation="grant-count"
            size="xs"
            type="button"
            variant="ghost"
          >
            clear
          </Button>
        ) : null}
        {filterActive ? (
          <span className="ml-auto font-mono text-xs tracking-label text-muted-foreground">
            {matchCount.toLocaleString()} match{matchCount === 1 ? "" : "es"}
          </span>
        ) : null}
      </div>
    </div>
  );
};

const SchemaSectionHeader = ({
  columns,
  counts,
  grantor,
  objects,
  onToggle,
  open,
  schema,
  unit,
}: {
  columns: string[];
  counts: Record<string, number>;
  grantor: string | null;
  objects: GrantedObject[];
  onToggle: () => void;
  open: boolean;
  schema: string;
  unit: string;
}) => (
  <Button
    aria-expanded={open}
    className="h-auto w-full items-center justify-start"
    onClick={onToggle}
    presentation="grant-entity"
    type="button"
    variant="ghost"
  >
    <ChevronRight
      className={cn(
        "size-3 shrink-0 text-muted-foreground transition-transform",
        open && "rotate-90"
      )}
    />
    <FolderTree className="size-3.5 shrink-0 text-muted-foreground" />
    <span className="flex min-w-0 flex-col items-start">
      <span className="truncate font-mono leading-tight font-medium text-(length:--text-caption)">
        {schema}
      </span>
      {isNonEmptyString(grantor) ? (
        <span className="truncate text-xs leading-tight text-muted-foreground">
          granted by{" "}
          <span className="font-mono text-xs text-foreground/75">
            {grantor}
          </span>
        </span>
      ) : null}
    </span>
    <span className="ml-auto shrink-0 font-mono text-xs tracking-label whitespace-nowrap text-foreground/78">
      <span className="font-medium">{objects.length.toLocaleString()}</span>
      <span className="ml-1 font-normal text-muted-foreground">
        {unit}
        {objects.length === 1 ? "" : "s"}
      </span>
    </span>
    <DensityStrip columns={columns} counts={counts} total={objects.length} />
  </Button>
);

const shouldShowHiddenObjectCount = (showAll: boolean, overflow: number) =>
  !showAll && overflow > 0;

const SchemaSectionBody = ({
  columns,
  counts,
  filterActive,
  filtered,
  grantOnly,
  isLarge,
  objects,
  onClear,
  onToggleGrant,
  onTogglePriv,
  privFilter,
  sample,
  schema,
  search,
  setSearch,
  setShowAll,
  showAll,
  unit,
}: {
  columns: string[];
  counts: Record<string, number>;
  filterActive: boolean;
  filtered: GrantedObject[];
  grantOnly: boolean;
  isLarge: boolean;
  objects: GrantedObject[];
  onClear: () => void;
  onToggleGrant: () => void;
  onTogglePriv: (name: string) => void;
  privFilter: Record<string, boolean>;
  sample: GrantedObject[];
  schema: string;
  search: string;
  setSearch: (value: string) => void;
  setShowAll: (value: boolean) => void;
  showAll: boolean;
  unit: string;
}) => {
  const overflow = filtered.length - sample.length;
  const hasOverflow = filtered.length > MAX_SAMPLE_ROWS;

  const handleShowMore = () => {
    setShowAll(!showAll);
  };

  return (
    <div className="flex flex-col pb-2 pl-6.5">
      {isLarge ? (
        <SchemaFilterBar
          columns={columns}
          counts={counts}
          filterActive={filterActive}
          grantOnly={grantOnly}
          matchCount={filtered.length}
          onClear={onClear}
          onToggleGrant={onToggleGrant}
          onTogglePriv={onTogglePriv}
          privFilter={privFilter}
          schema={schema}
          search={search}
          setSearch={setSearch}
          total={objects.length}
          unit={unit}
        />
      ) : null}
      {sample.length === 0 ? (
        <SearchEmptyState
          className="min-h-16"
          presentation="search-compact"
          resourceName={`${unit}s`}
        />
      ) : null}
      {sample.map((object) => (
        <ObjectRow columns={columns} key={object.key} object={object} />
      ))}
      {hasOverflow ? (
        <Button
          className="h-auto justify-start self-start"
          onClick={handleShowMore}
          presentation="grant-more"
          size="sm"
          type="button"
          variant="link"
        >
          {showAll
            ? "Show fewer"
            : `Show all ${filtered.length.toLocaleString()} ${unit}s${filterActive ? " matching filters" : ""}`}
          {shouldShowHiddenObjectCount(showAll, overflow) ? (
            <span className="ml-1.5 text-muted-foreground/70">
              · +{overflow.toLocaleString()} hidden
            </span>
          ) : null}
        </Button>
      ) : null}
    </div>
  );
};

interface SchemaSectionState {
  grantOnly: boolean;
  open: boolean;
  privFilter: Record<string, boolean>;
  search: string;
  showAll: boolean;
}

type SchemaSectionAction =
  | { type: "clearFilters" }
  | { type: "setSearch"; value: string }
  | { type: "setShowAll"; value: boolean }
  | { type: "toggleGrantOnly" }
  | { type: "toggleOpen" }
  | { name: string; type: "togglePriv" };

const schemaSectionReducer = (
  state: SchemaSectionState,
  action: SchemaSectionAction
) => {
  switch (action.type) {
    case "toggleOpen": {
      return { ...state, open: !state.open } satisfies SchemaSectionState;
    }
    case "setSearch": {
      return { ...state, search: action.value } satisfies SchemaSectionState;
    }
    case "togglePriv": {
      return {
        ...state,
        privFilter: {
          ...state.privFilter,
          [action.name]: !(state.privFilter[action.name] === true),
        },
      } satisfies SchemaSectionState;
    }
    case "toggleGrantOnly": {
      return {
        ...state,
        grantOnly: !state.grantOnly,
      } satisfies SchemaSectionState;
    }
    case "setShowAll": {
      return { ...state, showAll: action.value } satisfies SchemaSectionState;
    }
    case "clearFilters": {
      return {
        ...state,
        grantOnly: false,
        privFilter: {},
        search: "",
      } satisfies SchemaSectionState;
    }
    default: {
      return state;
    }
  }
};

const SchemaSection = ({
  columns,
  defaultOpen,
  objects,
  schema,
  type,
}: {
  columns: string[];
  defaultOpen: boolean;
  objects: GrantedObject[];
  schema: string;
  type: GrantObjectType;
}) => {
  const [state, dispatch] = useReducer(schemaSectionReducer, {
    grantOnly: false,
    open: defaultOpen,
    privFilter: {},
    search: "",
    showAll: false,
  });

  const { grantOnly, open, privFilter, search, showAll } = state;

  const counts = densityCounts(objects, columns);
  const grantor = dominantGrantor(objects);
  const unit = TYPE_UNIT[type] ?? "object";
  const isLarge = objects.length > AUTO_EXPAND_THRESHOLD;

  const activePrivs = Object.keys(privFilter).filter(
    (name) => privFilter[name] === true
  );

  const needle = search.trim().toLowerCase();
  const filterActive = needle.length > 0 || grantOnly || activePrivs.length > 0;

  const filtered = objects.filter((object) =>
    objectMatchesFilters({ object, needle, grantOnly, activePrivs })
  );

  const sample = showAll ? filtered : filtered.slice(0, MAX_SAMPLE_ROWS);

  const handleToggleSchema = () => {
    dispatch({ type: "toggleOpen" });
  };

  const handleClearSchemaFilters = () => {
    dispatch({ type: "clearFilters" });
  };

  const handleToggleGrantOnly = () => {
    dispatch({ type: "toggleGrantOnly" });
  };

  const handleTogglePrivilege = (name: string) => {
    dispatch({ name, type: "togglePriv" });
  };

  const handleSearchChange = (value: string) => {
    dispatch({ type: "setSearch", value });
  };

  const handleShowAllChange = (value: boolean) => {
    dispatch({ type: "setShowAll", value });
  };

  return (
    <div className="pl-9">
      <SchemaSectionHeader
        columns={columns}
        counts={counts}
        grantor={grantor}
        objects={objects}
        onToggle={handleToggleSchema}
        open={open}
        schema={schema}
        unit={unit}
      />
      {open ? (
        <SchemaSectionBody
          columns={columns}
          counts={counts}
          filterActive={filterActive}
          filtered={filtered}
          grantOnly={grantOnly}
          isLarge={isLarge}
          objects={objects}
          onClear={handleClearSchemaFilters}
          onToggleGrant={handleToggleGrantOnly}
          onTogglePriv={handleTogglePrivilege}
          privFilter={privFilter}
          sample={sample}
          schema={schema}
          search={search}
          setSearch={handleSearchChange}
          setShowAll={handleShowAllChange}
          showAll={showAll}
          unit={unit}
        />
      ) : null}
    </div>
  );
};

export { SchemaSection };
