"use client";

import { ChevronRight, Folder } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/querylane-ui/buttons/button";
import { Skeleton } from "@/components/ui/feedback/skeleton";
import {
  CATEGORY_META,
  type CategoryKey,
} from "@/features/data-explorer/catalog/categories";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import type { Selection } from "@/features/data-explorer/catalog/resource-selection";
import { highlightMatch } from "@/features/data-explorer/catalog/search-match";
import { ExplorerResourceButton } from "@/features/data-explorer/sidebar/resource-button";
import { cn } from "@/lib/utils";
import { CategoryInfiniteScrollSentinel } from "./infinite-scroll";
import type { VirtualResourceListItem } from "./items";
import { assertNeverVirtualResourceListItem } from "./items";

function NestedTreeRow({
  children,
  indented,
}: {
  children: ReactNode;
  indented?: boolean;
}) {
  return (
    <div
      className={cn(
        "ml-4 h-full border-l border-border",
        indented === true ? "pl-5" : "pl-1"
      )}
    >
      {children}
    </div>
  );
}

function SchemaTreeButton({
  controls,
  schema,
}: {
  controls: ResourceListItemControls;
  schema: SchemaSummary;
}) {
  const isActive = controls.activeSchemaId === schema.id;
  const isExpanded = isActive && controls.isActiveSchemaExpanded;

  return (
    <Button
      aria-expanded={isExpanded}
      className="h-7 w-full justify-start"
      data-active={isActive}
      onClick={() => {
        if (isActive) {
          controls.onToggleActiveSchema();
        } else {
          controls.onSelectSchema(schema);
        }
      }}
      presentation="tree-row"
      title={schema.name}
      variant="ghost"
    >
      <ChevronRight
        className={cn(
          "size-3.5 shrink-0 text-muted-foreground transition-transform",
          isExpanded && "rotate-90"
        )}
      />
      <Folder
        className={cn(
          "size-4 shrink-0",
          isActive ? "text-primary" : "text-muted-foreground"
        )}
      />
      <span className="min-w-0 flex-1 truncate text-left font-mono text-xs">
        {highlightMatch(schema.name, controls.query)}
      </span>
    </Button>
  );
}

const SCHEMA_SKELETON_ROWS = [
  { id: "first", width: "calc(100% * 2 / 3)" },
  { id: "second", width: "50%" },
  { id: "third", width: "60%" },
  { id: "fourth", width: "40%" },
  { id: "fifth", width: "50%" },
];

function SchemaLoadingRows() {
  return (
    <div
      className="animate-in space-y-1 py-1 animation-duration-200 fade-in motion-reduce:animate-none"
      data-testid="schema-list-loading"
      role="status"
    >
      {SCHEMA_SKELETON_ROWS.map((row) => (
        <div className="flex h-7 items-center gap-2 px-2" key={row.id}>
          <Skeleton className="size-3.5 shrink-0" />
          <Skeleton className="size-4 shrink-0" />
          <Skeleton
            className="h-3.5 w-(--skeleton-width)"
            style={{ "--skeleton-width": row.width }}
          />
        </div>
      ))}
      <span className="sr-only">Loading schemas</span>
    </div>
  );
}

function NestedLoadingRows() {
  return (
    <div
      className="animate-in space-y-1 py-1 animation-duration-200 fade-in motion-reduce:animate-none"
      data-testid="resource-list-loading"
    >
      {["first", "second", "third"].map((rowId) => (
        <div className="flex h-[26px] items-center gap-2 px-3" key={rowId}>
          <Skeleton className="size-4 shrink-0" />
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}

function ResourceListItem({
  controls,
  item,
}: {
  controls: ResourceListItemControls;
  item: VirtualResourceListItem;
}) {
  switch (item.kind) {
    case "schema":
      return <SchemaTreeButton controls={controls} schema={item.schema} />;
    case "schemas-sentinel": {
      const handleLoadMore = controls.onLoadMoreSchemas;

      return (
        <CategoryInfiniteScrollSentinel
          hasNextPage={item.hasNextPage}
          isFetchingNextPage={item.isFetchingNextPage}
          onLoadMore={handleLoadMore}
          scrollRoot={controls.scrollRoot}
        />
      );
    }
    case "loading":
      return (
        <NestedTreeRow>
          <NestedLoadingRows />
        </NestedTreeRow>
      );
    case "empty":
      return (
        <NestedTreeRow>
          <p className="px-3 py-1 text-xs text-muted-foreground">No objects</p>
        </NestedTreeRow>
      );
    case "category":
    case "resource":
    case "sentinel":
    default:
      return (
        <NestedTreeRow indented={item.kind !== "category"}>
          <CategoryListItem controls={controls} item={item} />
        </NestedTreeRow>
      );
  }
}

function CategoryListItem({
  controls,
  item,
}: {
  controls: ResourceListItemControls;
  item: Extract<
    VirtualResourceListItem,
    { kind: "category" | "resource" | "sentinel" }
  >;
}) {
  const meta = CATEGORY_META[item.category];

  switch (item.kind) {
    case "category": {
      const isOpen = controls.isCategoryOpen(item.category);

      return (
        <Button
          aria-expanded={isOpen}
          className="h-6 w-full justify-start"
          onClick={() => {
            controls.toggleCategory(item.category);
          }}
          presentation="tree-disclosure"
          variant="ghost"
        >
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 transition-transform",
              isOpen && "rotate-90"
            )}
          />
          <span className="text-xs font-medium tracking-wider uppercase">
            {meta.label}
          </span>
        </Button>
      );
    }
    case "resource": {
      const handleSelectResource = controls.onSelectResource;

      return (
        <ExplorerResourceButton
          category={item.category}
          icon={meta.icon}
          item={item.item}
          onSelectResource={handleSelectResource}
          query={controls.query}
          selection={controls.selection}
        />
      );
    }
    case "sentinel":
      return (
        <CategoryInfiniteScrollSentinel
          hasNextPage={item.hasNextPage}
          isFetchingNextPage={item.isFetchingNextPage}
          onLoadMore={() => {
            controls.onLoadMoreCategory(item.category);
          }}
          scrollRoot={controls.scrollRoot}
        />
      );
    default:
      return assertNeverVirtualResourceListItem(item);
  }
}

export interface ResourceListItemControls {
  activeSchemaId: string | null;
  isActiveSchemaExpanded: boolean;
  isCategoryOpen: (category: CategoryKey) => boolean;
  onLoadMoreCategory: (category: CategoryKey) => void;
  onLoadMoreSchemas: () => void;
  onSelectResource: (category: CategoryKey, name: string) => void;
  onSelectSchema: (schema: SchemaSummary) => void;
  onToggleActiveSchema: () => void;
  query: string;
  scrollRoot: HTMLDivElement | null;
  selection: Selection;
  toggleCategory: (category: CategoryKey) => void;
}

export { ResourceListItem, SchemaLoadingRows };
