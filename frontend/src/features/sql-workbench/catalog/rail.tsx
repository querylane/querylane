"use client";

import { Search, X } from "lucide-react";
import type { ComponentProps } from "react";
import { useState } from "react";
import { SearchEmptyState } from "@/components/section-feedback/search-empty-state";
import { AppInlineError } from "@/components/shell/errors/error-view";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Input } from "@/components/ui/querylane/forms/input";
import { LoadingRows } from "@/features/sql-workbench/catalog/loading-rows";
import { SchemaSection } from "@/features/sql-workbench/catalog/schema-section";
import type { CatalogSchemaNode } from "@/features/sql-workbench/catalog/tree";
import {
  buildCatalogTree,
  filterCatalogTree,
} from "@/features/sql-workbench/catalog/tree";
import { SQL_WORKBENCH_ERROR_CONTEXT } from "@/features/sql-workbench/execution/error";
import { useDatabaseCatalogQuery } from "@/hooks/api/database/catalog/overview";
import { normalizeAppUiError } from "@/lib/errors/normalize";

const SKELETON_ROWS = [
  { id: "first", width: "calc(100% * 2 / 3)" },
  { id: "second", width: "50%" },
  { id: "third", width: "60%" },
  { id: "fourth", width: "40%" },
  { id: "fifth", width: "50%" },
] as const;

const NO_TREE: CatalogSchemaNode[] = [];

const toggled = (set: ReadonlySet<string>, key: string) => {
  const next = new Set(set);

  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }

  return next;
};

/**
 * Object browser for the SQL workbench, rendered into the shared sidebar rail.
 * Clicking a relation expands its columns; names reach the editor only through
 * the explicit insert action. Each relation also offers a bounded
 * sample query and a jump into the Data Explorer.
 */
const SqlCatalogRail = (
  actions: ComponentProps<typeof SchemaSection>["actions"]
) => {
  const catalog = useDatabaseCatalogQuery({
    databaseId: actions.databaseId,
    instanceId: actions.instanceId,
  });

  const [query, setQuery] = useState("");

  const [expandedSchemas, setExpandedSchemas] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const [expandedRelations, setExpandedRelations] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const tree = catalog.data
    ? buildCatalogTree(catalog.data.schemas, catalog.data.objects)
    : NO_TREE;

  const filtered = filterCatalogTree(tree, query);
  const filtering = query.trim() !== "";

  const showEmptyState =
    catalog.isSuccess && filtering && filtered.length === 0;

  const toggleSchema = (schemaId: string) => {
    setExpandedSchemas((current) => toggled(current, schemaId));
  };

  const toggleRelation = (key: string) => {
    setExpandedRelations((current) => toggled(current, key));
  };

  const clearQuery = () => {
    setQuery("");
  };

  const handleRetryCatalog = async () => await catalog.refetch();

  let body: React.ReactNode;

  if (catalog.isPending) {
    body = <LoadingRows rows={SKELETON_ROWS} />;
  } else if (catalog.isError) {
    body = (
      <div className="p-2">
        <AppInlineError
          error={normalizeAppUiError(
            catalog.error,
            SQL_WORKBENCH_ERROR_CONTEXT
          )}
          onRetry={handleRetryCatalog}
        />
      </div>
    );
  } else if (showEmptyState) {
    body = <SearchEmptyState resourceName="tables and views" />;
  } else {
    body = (
      <ul aria-label="Schemas">
        {filtered.map((schema) => (
          <SchemaSection
            actions={actions}
            expanded={filtering || expandedSchemas.has(schema.id)}
            expandedRelations={expandedRelations}
            key={schema.id}
            onToggle={toggleSchema}
            onToggleRelation={toggleRelation}
            query={query}
            schema={schema}
          />
        ))}
      </ul>
    );
  }

  return (
    <aside
      aria-label="Database objects"
      className="flex size-full min-h-0 flex-1 flex-col"
    >
      <div className="px-2 pt-2 pb-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Filter tables and views"
            className="h-7"
            onValueChange={setQuery}
            placeholder="Filter…"
            presentation="search-clearable"
            value={query}
          />
          {query ? (
            <Button
              aria-label="Clear filter"
              className="absolute top-1/2 right-1.5 size-5 -translate-y-1/2"
              onClick={clearQuery}
              presentation="unpadded"
              size="icon"
              variant="ghost"
            >
              <X className="size-3" />
            </Button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {catalog.data?.coverage.isPartial === true ? (
          <p className="px-2 pb-1.5 text-xs text-muted-foreground">
            Showing the first {catalog.data.coverage.objectLimit} objects.
          </p>
        ) : null}
        {body}
      </div>
    </aside>
  );
};

export { SqlCatalogRail };
