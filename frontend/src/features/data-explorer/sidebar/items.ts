import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import { CATEGORY_ORDER } from "@/features/data-explorer/catalog/categories";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import type { ResourceItem } from "@/features/data-explorer/catalog/resource-selection";
import { matchesQuery } from "@/features/data-explorer/catalog/search-match";
import type { LoadingPhase } from "./loading-phase";

interface CategoryPaginationState {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLoading?: boolean | undefined;
}

type VirtualResourceListItem =
  | {
      category: CategoryKey;
      key: string;
      kind: "category";
    }
  | {
      category: CategoryKey;
      item: ResourceItem;
      key: string;
      kind: "resource";
    }
  | {
      category: CategoryKey;
      hasNextPage: boolean;
      isFetchingNextPage: boolean;
      key: string;
      kind: "sentinel";
    }
  | {
      key: string;
      kind: "schema";
      schema: SchemaSummary;
    }
  | {
      hasNextPage: boolean;
      isFetchingNextPage: boolean;
      key: string;
      kind: "schemas-sentinel";
    }
  | {
      key: string;
      kind: "loading";
    }
  | {
      key: string;
      kind: "empty";
    };

const hasMoreCategoryItems = (pagination: CategoryPaginationState) =>
  pagination.hasNextPage || pagination.isFetchingNextPage;

const shouldSkipCategory = (
  items: ResourceItem[],
  pagination: CategoryPaginationState
) => items.length === 0 && !hasMoreCategoryItems(pagination);

const flattenActiveSchemaItems = ({
  categoryPagination,
  expandedCategories,
  itemsByCategory,
}: {
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>;
  expandedCategories: Set<CategoryKey>;
  itemsByCategory: Record<CategoryKey, ResourceItem[]>;
}) => {
  const flatItems: VirtualResourceListItem[] = [];

  for (const category of CATEGORY_ORDER) {
    const allItems = itemsByCategory[category];
    const pagination = categoryPagination[category];

    if (shouldSkipCategory(allItems, pagination)) {
      continue;
    }

    flatItems.push({
      category,
      key: `${category}:category`,
      kind: "category",
    });

    if (!expandedCategories.has(category)) {
      continue;
    }

    for (const item of allItems) {
      flatItems.push({
        category,
        item,
        key: `${category}:resource:${item.name}`,
        kind: "resource",
      });
    }

    if (hasMoreCategoryItems(pagination)) {
      flatItems.push({
        category,
        hasNextPage: pagination.hasNextPage,
        isFetchingNextPage: pagination.isFetchingNextPage,
        key: `${category}:sentinel`,
        kind: "sentinel",
      });
    }
  }

  return flatItems;
};

const expandedSchemaChildren = ({
  categoryPagination,
  expandedCategories,
  itemsByCategory,
  loadingPhase,
  query,
  schemaId,
}: {
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>;
  expandedCategories: Set<CategoryKey>;
  itemsByCategory: Record<CategoryKey, ResourceItem[]> | null;
  loadingPhase: LoadingPhase;
  query: string;
  schemaId: string;
}) => {
  if (loadingPhase === "pending") {
    return [] satisfies VirtualResourceListItem[];
  }

  if (loadingPhase === "skeleton") {
    return [
      { key: `schema:${schemaId}:loading`, kind: "loading" },
    ] satisfies VirtualResourceListItem[];
  }

  const children = itemsByCategory
    ? flattenActiveSchemaItems({
        categoryPagination,
        expandedCategories,
        itemsByCategory,
      })
    : [];

  if (children.length === 0 && query.trim().length === 0) {
    return [
      { key: `schema:${schemaId}:empty`, kind: "empty" },
    ] satisfies VirtualResourceListItem[];
  }

  return children;
};

const flattenObjectTreeItems = ({
  activeSchemaId,
  categoryPagination,
  expandedCategories,
  isActiveSchemaExpanded,
  itemsByCategory,
  loadingPhase,
  query,
  schemas,
}: {
  activeSchemaId: string | null;
  categoryPagination: Record<CategoryKey | "schemas", CategoryPaginationState>;
  expandedCategories: Set<CategoryKey>;
  isActiveSchemaExpanded: boolean;
  itemsByCategory: Record<CategoryKey, ResourceItem[]> | null;
  loadingPhase: LoadingPhase;
  query: string;
  schemas: SchemaSummary[];
}) => {
  const flatItems: VirtualResourceListItem[] = [];

  for (const schema of schemas) {
    const isActive = schema.id === activeSchemaId;

    if (!(isActive || matchesQuery(schema.name, query))) {
      continue;
    }

    flatItems.push({ key: `schema:${schema.id}`, kind: "schema", schema });

    if (isActive && isActiveSchemaExpanded) {
      flatItems.push(
        ...expandedSchemaChildren({
          categoryPagination,
          expandedCategories,
          itemsByCategory,
          loadingPhase,
          query,
          schemaId: schema.id,
        })
      );
    }
  }

  const schemasPagination = categoryPagination.schemas;

  if (schemasPagination.hasNextPage || schemasPagination.isFetchingNextPage) {
    flatItems.push({
      hasNextPage: schemasPagination.hasNextPage,
      isFetchingNextPage: schemasPagination.isFetchingNextPage,
      key: "schemas:sentinel",
      kind: "schemas-sentinel",
    });
  }

  return flatItems;
};

const assertNeverVirtualResourceListItem = (_item: never): never => {
  throw new Error("Unexpected resource list item");
};

export type { CategoryPaginationState, VirtualResourceListItem };

export { assertNeverVirtualResourceListItem, flattenObjectTreeItems };
