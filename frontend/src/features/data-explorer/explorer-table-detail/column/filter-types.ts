type ColumnDefaultFilter = "has-default" | "no-default";

type ColumnGenerationFilter = "generated" | "identity" | "regular";

type ColumnKeyFilter = "foreign" | "index" | "none" | "primary" | "unique";

type ColumnNullabilityFilter = "not-null" | "nullable";

interface ColumnDetailFilters {
  defaultKinds?: ColumnDefaultFilter[] | undefined;
  generationKinds?: ColumnGenerationFilter[] | undefined;
  keyKinds?: ColumnKeyFilter[] | undefined;
  nullability?: ColumnNullabilityFilter[] | undefined;
  typeCategories?: string[] | undefined;
}

export type {
  ColumnDefaultFilter,
  ColumnDetailFilters,
  ColumnGenerationFilter,
  ColumnKeyFilter,
  ColumnNullabilityFilter,
};
