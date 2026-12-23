"use client";

import { cn } from "cn";
import { ChevronRight, Database, FolderTree } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import type { GrantsView } from "@/components/console-pages/role/detail/role-detail-search";
import type { LoadedFacetState } from "@/components/console-pages/role/grants/facet-preview";
import { EM_DASH } from "@/components/console-pages/role/grants/facet-preview";
import type { SchemaGrantGroup } from "@/components/console-pages/role/grants/model/schema-index";
import { schemaBreakdownLabel } from "@/components/console-pages/role/grants/model/schema-index";
import { CountPill } from "@/components/console-pages/role/grants/role-grants-pills";
import { Button } from "@/components/ui/querylane/buttons/button";
import { isNonEmptyString } from "@/lib/value-guards";

const SectionHead = ({
  count,
  hint,
  partial = false,
  title,
}: {
  count?: number;
  hint?: string;
  partial?: boolean;
  title: string;
}) => (
  <div className="flex items-baseline gap-2.5 px-0.5">
    <span className="text-sm font-semibold text-foreground">{title}</span>
    {count === undefined ? null : <CountPill partial={partial} value={count} />}
    {isNonEmptyString(hint) ? (
      <span className="ml-auto text-xs text-muted-foreground">{hint}</span>
    ) : null}
  </div>
);

const TotalBadge = ({
  partial = false,
  unit,
  value,
}: {
  partial?: boolean;
  unit: string;
  value: number;
}) => (
  <span className="flex flex-col items-end whitespace-nowrap">
    <span className="font-mono leading-tight font-medium tracking-tight text-(length:--text-body) text-foreground">
      {value.toLocaleString()}
    </span>
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <span>
        {unit}
        {value === 1 ? "" : "s"}
      </span>
      {partial ? <span>Partial</span> : null}
    </span>
  </span>
);

const DrillRow = ({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) => (
  <Button
    className="group h-auto w-full items-center justify-start"
    onClick={onClick}
    presentation="grant-overview"
    type="button"
    variant="ghost"
  >
    {children}
    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
  </Button>
);

const SchemaListRow = ({
  databaseName,
  group,
  onNavigate,
  partial,
}: {
  databaseName: string | undefined;
  group: SchemaGrantGroup;
  onNavigate: (next: GrantsView) => void;
  partial: boolean;
}) => {
  const Icon = group.database ? Database : FolderTree;

  const name = group.database
    ? (databaseName ?? "Database scope")
    : group.schema;

  const targetSchema = group.database
    ? (databaseName ?? group.schema)
    : group.schema;

  const handleOpenSchema = () => {
    onNavigate({ kind: "schema", schema: targetSchema });
  };

  return (
    <DrillRow onClick={handleOpenSchema}>
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span className="truncate font-mono font-medium text-(length:--text-caption-lg) text-foreground">
          {name}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {partial
            ? "Available direct grant results"
            : schemaBreakdownLabel(group)}
        </span>
      </span>
      <TotalBadge partial={partial} unit="grant" value={group.total} />
    </DrillRow>
  );
};

const ReachRow = ({
  count,
  desc,
  icon: Icon,
  iconClassName,
  name,
  onClick,
  partial,
  state,
  unit,
}: {
  count: number;
  desc: string;
  icon: ComponentType<{ className?: string }>;
  iconClassName: string;
  name: string;
  onClick: () => void;
  partial: boolean;
  state: LoadedFacetState;
  unit: string;
}) => {
  let detail = desc;

  if (state === "error") {
    detail = "Couldn't load — data unavailable";
  } else if (state === "loading") {
    detail = "Loading…";
  }

  let total: ReactNode = (
    <span className="font-mono text-sm text-muted-foreground/50">
      {EM_DASH}
    </span>
  );

  if (state === "ready" && count > 0) {
    total = <TotalBadge partial={partial} unit={unit} value={count} />;
  } else if (state !== "ready") {
    total = null;
  }

  return (
    <DrillRow onClick={onClick}>
      <Icon className={cn("size-4 shrink-0", iconClassName)} />
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <span className="truncate font-sans font-medium text-(length:--text-caption-lg) text-foreground">
          {name}
        </span>
        <span
          className={cn(
            "truncate text-xs",
            state === "error" ? "text-destructive/80" : "text-muted-foreground"
          )}
        >
          {detail}
        </span>
      </span>
      {total}
    </DrillRow>
  );
};

export { ReachRow, SchemaListRow, SectionHead };
