"use client";

import { useTransport } from "@connectrpc/connect-query";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronRight,
  Eye,
  Folder,
  Grid3x3,
  KeyRound,
  Play,
  TextCursorInput,
} from "lucide-react";
import { Button } from "@/components/querylane-ui/buttons/button";
import { AppInlineError } from "@/components/shell/errors/error-view";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { highlightMatch } from "@/features/data-explorer/catalog/search-match";
import { MaterializedViewIcon } from "@/features/data-explorer/objects/icons";
import { relationColumnsQueryOptions } from "@/features/sql-workbench/catalog/columns-query";
import {
  qualifiedRelationName,
  quoteIdentifier,
} from "@/features/sql-workbench/catalog/identifiers";
import { LoadingRows } from "@/features/sql-workbench/catalog/loading-rows";
import {
  relationKey,
  type SqlRelation,
} from "@/features/sql-workbench/catalog/relation";
import type { CatalogSchemaNode } from "@/features/sql-workbench/catalog/tree";
import { SQL_WORKBENCH_ERROR_CONTEXT } from "@/features/sql-workbench/execution/error";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { cn } from "@/lib/utils";

const EXPLORER_ROUTE =
  "/instances/$instanceId/databases/$databaseId/explorer" as const;

const COLUMN_SKELETON_ROWS = [
  { id: "first", width: "50%" },
  { id: "second", width: "40%" },
  { id: "third", width: "60%" },
] as const;

interface CatalogRailActions {
  databaseId: string;
  /** The active tab's schema: names in it are inserted unqualified. */
  defaultSchema: string;
  instanceId: string;
  /** Inserts SQL text at the editor cursor. */
  onInsert: (text: string) => void;
  /** Opens a bounded SELECT for the relation in a new query tab and runs it. */
  onQueryRelation: (relation: SqlRelation) => void;
}

function relationIcon(relation: SqlRelation) {
  if (relation.kind === "table") {
    return Grid3x3;
  }

  return relation.isMaterialized ? MaterializedViewIcon : Eye;
}

function RelationLabel({
  icon: Icon,
  name,
  query,
}: {
  icon: ReturnType<typeof relationIcon>;
  name: string;
  query: string;
}) {
  return (
    <>
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-left">
        {highlightMatch(name, query)}
      </span>
    </>
  );
}

function InsertAction({
  label,
  onInsert,
}: {
  label: string;
  onInsert: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            className="size-6"
            onClick={onInsert}
            presentation="muted"
            size="icon-xs"
            variant="ghost"
          >
            <TextCursorInput className="size-3.5" />
          </Button>
        }
      />
      <TooltipContent side="top">Insert at the cursor</TooltipContent>
    </Tooltip>
  );
}

const ROW_ACTIONS_CLASS =
  "absolute inset-y-0 right-1 flex items-center bg-sidebar opacity-0 pointer-coarse:opacity-100 transition-opacity focus-within:opacity-100";

function RelationColumns({
  actions,
  relation,
}: {
  actions: CatalogRailActions;
  relation: SqlRelation;
}) {
  const transport = useTransport();

  const columns = useQuery(
    relationColumnsQueryOptions(transport, {
      databaseId: actions.databaseId,
      instanceId: actions.instanceId,
      kind: relation.kind,
      name: relation.name,
      schema: relation.schema,
    })
  );

  if (columns.isPending) {
    return (
      <div className="pl-7">
        <LoadingRows rows={COLUMN_SKELETON_ROWS} />
      </div>
    );
  }

  if (columns.isError) {
    return (
      <div className="py-1 pr-2 pl-7">
        <AppInlineError
          error={normalizeAppUiError(
            columns.error,
            SQL_WORKBENCH_ERROR_CONTEXT
          )}
          onRetry={() => columns.refetch()}
        />
      </div>
    );
  }

  if (columns.data.length === 0) {
    return (
      <p className="py-1 pr-2 pl-9 text-xs text-muted-foreground">No columns</p>
    );
  }

  return (
    <ul className="py-0.5">
      {columns.data.map((column) => {
        const identifier = quoteIdentifier(column.name);

        return (
          <li
            className="group/column relative flex h-6 items-center gap-2 rounded-sm pr-2 pl-9 text-xs hover:bg-accent/60"
            key={column.name}
          >
            <span className="absolute inset-y-0 left-2 flex items-center opacity-0 transition-opacity group-focus-within/column:opacity-100 group-hover/column:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
              <InsertAction
                label={`Insert ${column.name} at the cursor`}
                onInsert={() => {
                  actions.onInsert(identifier);
                }}
              />
            </span>
            {column.isPrimaryKey ? (
              <KeyRound
                aria-label="Primary key"
                className="size-3 shrink-0 text-chart-4"
              />
            ) : null}
            <span className="min-w-0 flex-1 truncate font-mono">
              {column.name}
            </span>
            <span className="max-w-[45%] truncate font-mono text-muted-foreground">
              {column.type}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function RelationRow({
  actions,
  expanded,
  onToggle,
  query,
  relation,
}: {
  actions: CatalogRailActions;
  expanded: boolean;
  onToggle: () => void;
  query: string;
  relation: SqlRelation;
}) {
  const Icon = relationIcon(relation);
  const qualified = qualifiedRelationName(relation, actions.defaultSchema);
  const expandable = relation.kind === "table" || relation.isMaterialized;

  return (
    <li>
      <div className="group/row relative flex items-center gap-0.5 pr-1">
        {expandable ? (
          <Button
            aria-expanded={expanded}
            className="h-[26px] min-w-0 flex-1 justify-start"
            onClick={onToggle}
            presentation="sql-relation-row"
            variant="ghost"
          >
            <ChevronRight
              aria-hidden="true"
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform",
                expanded && "rotate-90"
              )}
            />
            <RelationLabel icon={Icon} name={relation.name} query={query} />
          </Button>
        ) : (
          <div className="flex h-[26px] min-w-0 flex-1 items-center gap-2 px-1.5 text-(length:--text-caption)">
            <span aria-hidden="true" className="size-3.5 shrink-0" />
            <RelationLabel icon={Icon} name={relation.name} query={query} />
          </div>
        )}
        <span
          className={cn(
            ROW_ACTIONS_CLASS,
            "group-focus-within/row:opacity-100 group-hover/row:opacity-100"
          )}
        >
          <InsertAction
            label={`Insert ${qualified} at the cursor`}
            onInsert={() => {
              actions.onInsert(qualified);
            }}
          />
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={`Query ${qualified}`}
                  className="size-6"
                  onClick={() => {
                    actions.onQueryRelation(relation);
                  }}
                  presentation="muted"
                  size="icon-xs"
                  variant="ghost"
                >
                  <Play className="size-3.5" />
                </Button>
              }
            />
            <TooltipContent side="top">
              Select the first 100 rows in a new tab
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={`Open ${qualified} in Data Explorer`}
                  className="size-6"
                  presentation="muted"
                  render={
                    <Link
                      params={{
                        databaseId: actions.databaseId,
                        instanceId: actions.instanceId,
                      }}
                      search={{
                        category: relation.kind === "view" ? "views" : "tables",
                        name: relation.name,
                        schema: relation.schema,
                      }}
                      to={EXPLORER_ROUTE}
                    />
                  }
                  size="icon-xs"
                  variant="ghost"
                >
                  <ArrowUpRight className="size-3.5" />
                </Button>
              }
            />
            <TooltipContent side="top">Open in Data Explorer</TooltipContent>
          </Tooltip>
        </span>
      </div>
      {expanded && expandable ? (
        <RelationColumns actions={actions} relation={relation} />
      ) : null}
    </li>
  );
}

function SchemaSection({
  actions,
  expanded,
  expandedRelations,
  onToggle,
  onToggleRelation,
  query,
  schema,
}: {
  actions: CatalogRailActions;
  expanded: boolean;
  expandedRelations: ReadonlySet<string>;
  onToggle: () => void;
  onToggleRelation: (key: string) => void;
  query: string;
  schema: CatalogSchemaNode;
}) {
  return (
    <li>
      <Button
        aria-expanded={expanded}
        className="h-7 w-full justify-start"
        data-active={expanded}
        onClick={onToggle}
        presentation="tree-row"
        title={schema.id}
        variant="ghost"
      >
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-90"
          )}
        />
        <Folder
          className={cn(
            "size-4 shrink-0",
            expanded ? "text-primary" : "text-muted-foreground"
          )}
        />
        <span className="min-w-0 flex-1 truncate text-left font-mono text-xs">
          {highlightMatch(schema.id, query)}
        </span>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {schema.relations.length}
        </span>
      </Button>
      {expanded ? (
        <ul className="pl-2">
          {schema.relations.length === 0 ? (
            <li className="py-1 pl-7 text-xs text-muted-foreground">
              No tables or views
            </li>
          ) : null}
          {schema.relations.map((relation) => {
            const key = relationKey(relation);

            return (
              <RelationRow
                actions={actions}
                expanded={expandedRelations.has(key)}
                key={key}
                onToggle={() => {
                  onToggleRelation(key);
                }}
                query={query}
                relation={relation}
              />
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

export { SchemaSection };
