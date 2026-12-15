import type { FacetedFilterOption } from "@/components/ui/tables/data-table/facet-types";
import type {
  ColumnDefaultFilter,
  ColumnGenerationFilter,
  ColumnKeyFilter,
  ColumnNullabilityFilter,
} from "@/features/data-explorer/explorer-table-detail/column/filter-types";

type ColumnFacetOption<Value extends string> = FacetedFilterOption & {
  value: Value;
};

const COLUMN_DEFAULT_FILTER_OPTIONS = [
  { label: "Has default", value: "has-default" },
  { label: "No default", value: "no-default" },
] satisfies ColumnFacetOption<ColumnDefaultFilter>[];

const COLUMN_GENERATION_FILTER_OPTIONS = [
  { label: "Identity", value: "identity" },
  { label: "Generated", value: "generated" },
  { label: "Regular", value: "regular" },
] satisfies ColumnFacetOption<ColumnGenerationFilter>[];

const COLUMN_KEY_FILTER_OPTIONS = [
  { label: "Primary key", value: "primary" },
  { label: "Foreign key", value: "foreign" },
  { label: "Unique", value: "unique" },
  { label: "Index", value: "index" },
  { label: "No key", value: "none" },
] satisfies ColumnFacetOption<ColumnKeyFilter>[];

const COLUMN_NULLABILITY_FILTER_OPTIONS = [
  { label: "Not null", value: "not-null" },
  { label: "Nullable", value: "nullable" },
] satisfies ColumnFacetOption<ColumnNullabilityFilter>[];

const presentColumnOptions = <Value extends string>(
  values: Value[],
  options: readonly ColumnFacetOption<Value>[]
) => {
  const present = new Set(values);

  return options.filter((option) => present.has(option.value));
};

export {
  COLUMN_DEFAULT_FILTER_OPTIONS,
  COLUMN_GENERATION_FILTER_OPTIONS,
  COLUMN_KEY_FILTER_OPTIONS,
  COLUMN_NULLABILITY_FILTER_OPTIONS,
  presentColumnOptions,
};
