"use client";

import { useState } from "react";
import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import type {
  ResourceItem,
  Selection,
} from "@/features/data-explorer/catalog/resource-selection";
import type { CategoryPaginationState } from "./items";
import { flattenObjectTreeItems } from "./items";
import { useCalmLoadingPhase } from "./loading-phase";
import type { ResourceListItemControls } from "./row";
import { ResourceListItem } from "./row";
import { useResourceListVirtualizer } from "./use-row-virtualizer";

const ObjectTreeList = ({
  activeSchema,
  categoryPagination,
  expandedCategories,
  itemsByCategory,
  onLoadMoreCategory,
  onLoadMoreSchemas,
  onSelectResource,
  onSelectSchema,
  query,
  resourcesLoading,
  schemas,
  selection,
  setExpandedCategories,
}: {
  activeSchema: SchemaSummary | null;
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>;
  expandedCategories: Set<CategoryKey>;
  itemsByCategory: Record<CategoryKey, ResourceItem[]> | null;
  onLoadMoreCategory: (category: CategoryKey) => void;
  onLoadMoreSchemas: () => void;
  onSelectResource: (category: CategoryKey, name: string) => void;
  onSelectSchema: (schema: SchemaSummary) => void;
  query: string;
  resourcesLoading: boolean;
  schemas: SchemaSummary[];
  selection: Selection;
  setExpandedCategories: (
    update: (prev: Set<CategoryKey>) => Set<CategoryKey>
  ) => void;
}) => {
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null
  );

  const [collapsedSchemaId, setCollapsedSchemaId] = useState<string | null>(
    null
  );

  const activeSchemaId = activeSchema?.id ?? null;

  const isActiveSchemaExpanded =
    activeSchemaId !== null && collapsedSchemaId !== activeSchemaId;

  const isCategoryOpen = (category: CategoryKey) =>
    expandedCategories.has(category);

  const toggleCategory = (category: CategoryKey) => {
    setExpandedCategories((previous) => {
      const next = new Set(previous);

      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }

      return next;
    });
  };

  const loadingPhase = useCalmLoadingPhase(resourcesLoading);

  const flatItems = flattenObjectTreeItems({
    activeSchemaId,
    categoryPagination,
    expandedCategories,
    isActiveSchemaExpanded,
    itemsByCategory,
    loadingPhase,
    query,
    schemas,
  });

  const itemControls: ResourceListItemControls = {
    activeSchemaId,
    isActiveSchemaExpanded,
    isCategoryOpen,
    onLoadMoreCategory,
    onLoadMoreSchemas,
    onSelectResource,
    onSelectSchema: (schema) => {
      setCollapsedSchemaId(null);

      onSelectSchema(schema);
    },
    onToggleActiveSchema: () => {
      setCollapsedSchemaId(isActiveSchemaExpanded ? activeSchemaId : null);
    },
    query,
    scrollRoot: scrollElement,
    selection,
    toggleCategory,
  };

  const { totalSize, virtualItems } = useResourceListVirtualizer({
    items: flatItems,
    scrollElement,
  });

  return (
    <div
      className="min-h-0 flex-1 overflow-auto"
      data-testid="resource-list-scroll"
      ref={setScrollElement}
    >
      <ul
        className="relative m-0 h-(--virtual-height) w-full list-none p-0"
        style={{ "--virtual-height": `${totalSize}px` }}
      >
        {virtualItems.map((virtualItem) => {
          const listItem = flatItems[virtualItem.index];

          if (!listItem) {
            return null;
          }

          return (
            <li
              className="absolute top-0 left-0 h-(--virtual-height) w-full transform-(--virtual-transform)"
              key={virtualItem.key}
              style={{
                "--virtual-height": `${virtualItem.size}px`,
                "--virtual-transform": `translateY(${virtualItem.start}px)`,
              }}
            >
              <ResourceListItem controls={itemControls} item={listItem} />
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export { ObjectTreeList };
