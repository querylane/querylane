import { useState } from "react";
import {
  COLUMN_DEFAULT_FILTER_OPTIONS,
  COLUMN_GENERATION_FILTER_OPTIONS,
  COLUMN_KEY_FILTER_OPTIONS,
  COLUMN_NULLABILITY_FILTER_OPTIONS,
  presentColumnOptions,
} from "@/features/data-explorer/explorer-table-detail/column/facets";
import {
  columnDefaultKind,
  columnGenerationKinds,
  columnKeyKinds,
  columnNullability,
  columnTypeCategory,
  filterColumnDetailRows,
} from "@/features/data-explorer/explorer-table-detail/column/filter-rows";
import { deriveColumnRows } from "@/features/data-explorer/explorer-table-detail/column/rows";
import { uniqueSortedOptions } from "@/features/data-explorer/explorer-table-detail/inventory-options";
import { deriveMetadataToolbar } from "@/features/data-explorer/explorer-table-detail/metadata";
import { collectQueryErrors } from "@/features/data-explorer/explorer-table-detail/query-state";
import {
  FacetFilterBar,
  TabError,
  TabSkeleton,
} from "@/features/data-explorer/explorer-table-detail/shared-ui";
import type {
  useListTableColumnsQuery,
  useListTableConstraintsQuery,
  useListTableIndexesQuery,
} from "@/hooks/api/table/structure";
import { ColumnsInventoryTable } from "./inventory-table";

const selectedFacetValues = <Value extends string>(
  options: readonly { value: Value }[],
  selected: readonly string[]
) => {
  const selectedValues = new Set(selected);

  return options.flatMap((option) =>
    selectedValues.has(option.value) ? [option.value] : []
  );
};

const ColumnsTab = ({
  columnsQuery,
  constraintsQuery,
  indexesQuery,
}: {
  columnsQuery: ReturnType<typeof useListTableColumnsQuery>;
  constraintsQuery: ReturnType<typeof useListTableConstraintsQuery>;
  indexesQuery: ReturnType<typeof useListTableIndexesQuery>;
}) => {
  const [typeCategories, setTypeCategories] = useState<string[]>([]);
  const [keyKinds, setKeyKinds] = useState<string[]>([]);
  const [nullability, setNullability] = useState<string[]>([]);
  const [defaultKinds, setDefaultKinds] = useState<string[]>([]);
  const [generationKinds, setGenerationKinds] = useState<string[]>([]);

  const toolbar = deriveMetadataToolbar([
    columnsQuery,
    constraintsQuery,
    indexesQuery,
  ]);

  const errors = collectQueryErrors(
    {
      endpoint: "ListTableColumns",
      label: "Columns",
      query: columnsQuery,
    },
    {
      endpoint: "ListTableConstraints",
      label: "Constraints",
      query: constraintsQuery,
    },
    {
      endpoint: "ListTableIndexes",
      label: "Indexes",
      query: indexesQuery,
    }
  );

  if (errors.length > 0) {
    return (
      <TabError errors={errors} onRetry={toolbar.handleRetry} tab="columns" />
    );
  }

  if (
    !(columnsQuery.data && constraintsQuery.data && indexesQuery.data) ||
    columnsQuery.isLoading ||
    constraintsQuery.isLoading ||
    indexesQuery.isLoading
  ) {
    return <TabSkeleton />;
  }

  const rows = deriveColumnRows(
    columnsQuery.data.columns,
    constraintsQuery.data.constraints,
    indexesQuery.data.indexes
  );

  const filteredRows = filterColumnDetailRows(rows, {
    defaultKinds: selectedFacetValues(
      COLUMN_DEFAULT_FILTER_OPTIONS,
      defaultKinds
    ),
    generationKinds: selectedFacetValues(
      COLUMN_GENERATION_FILTER_OPTIONS,
      generationKinds
    ),
    keyKinds: selectedFacetValues(COLUMN_KEY_FILTER_OPTIONS, keyKinds),
    nullability: selectedFacetValues(
      COLUMN_NULLABILITY_FILTER_OPTIONS,
      nullability
    ),
    typeCategories,
  });

  return (
    <ColumnsInventoryTable
      filters={
        <FacetFilterBar
          filters={[
            {
              handleSelectedValuesChange: setTypeCategories,
              label: "Type",
              options: uniqueSortedOptions(
                rows.map((value) => columnTypeCategory(value))
              ),
              selectedValues: typeCategories,
            },
            {
              handleSelectedValuesChange: setKeyKinds,
              label: "Key",
              options: presentColumnOptions(
                rows.flatMap((value) => columnKeyKinds(value)),
                COLUMN_KEY_FILTER_OPTIONS
              ),
              selectedValues: keyKinds,
            },
            {
              handleSelectedValuesChange: setNullability,
              label: "Nullability",
              options: presentColumnOptions(
                rows.map((value) => columnNullability(value)),
                COLUMN_NULLABILITY_FILTER_OPTIONS
              ),
              selectedValues: nullability,
            },
            {
              handleSelectedValuesChange: setDefaultKinds,
              label: "Default",
              options: presentColumnOptions(
                rows.map((value) => columnDefaultKind(value)),
                COLUMN_DEFAULT_FILTER_OPTIONS
              ),
              selectedValues: defaultKinds,
            },
            {
              handleSelectedValuesChange: setGenerationKinds,
              label: "Generation",
              options: presentColumnOptions(
                rows.flatMap((value) => columnGenerationKinds(value)),
                COLUMN_GENERATION_FILTER_OPTIONS
              ),
              selectedValues: generationKinds,
            },
          ]}
        />
      }
      hasUnfilteredRows={rows.length > 0}
      rows={filteredRows}
      toolbar={toolbar}
    />
  );
};

export { ColumnsTab };
