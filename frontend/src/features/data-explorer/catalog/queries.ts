import { Code, ConnectError } from "@connectrpc/connect";
import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import type {
  SchemaSummary,
  TableSummary,
  ViewSummary,
} from "@/features/data-explorer/catalog/items";
import {
  getItemsForCategory,
  pickDefaultSchema,
} from "@/features/data-explorer/catalog/items";
import { queryPages } from "@/features/data-explorer/catalog/query-pages";
import type { ResourceItem } from "@/features/data-explorer/catalog/resource-selection";
import {
  buildSelectedResourceName,
  injectSelectedResource,
  selectedTableName,
  selectedViewName,
} from "@/features/data-explorer/catalog/selected-resource";
import type { TableListSort } from "@/features/data-explorer/catalog/table-list-sort";
import { tableListSortToOrderBy } from "@/features/data-explorer/catalog/table-list-sort";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import type { selectionFromSearch } from "@/features/data-explorer/use-data-explorer-state";
import {
  schemasForDatabaseQueryInput,
  useGetSchemaQuery,
  useListSchemasInfiniteQuery,
} from "@/hooks/api/schema";
import { useGetTableQuery } from "@/hooks/api/table/detail";
import {
  tablesForSchemaQueryInput,
  useListTablesInfiniteQuery,
} from "@/hooks/api/table/list";
import {
  useGetViewQuery,
  useListViewsInfiniteQuery,
  viewsForSchemaQueryInput,
} from "@/hooks/api/view/queries";
import { buildSchemaName } from "@/lib/resources/names";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { isNonEmptyString } from "@/lib/value-guards";
import { Table_TableType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  View_ViewType,
  ViewView,
} from "@/protogen/querylane/console/v1alpha1/view_pb";

type ExplorerSelection = ReturnType<typeof selectionFromSearch>;

const useExplorerSchemaState = ({
  databaseId,
  instanceId,
  search,
}: {
  databaseId: string;
  instanceId: string;
  search: DataExplorerSearch;
}) => {
  const schemasQuery = useListSchemasInfiniteQuery(
    schemasForDatabaseQueryInput({ databaseId, instanceId }),
    {}
  );

  const schemas = flattenSchemaSummaries(queryPages(schemasQuery.data));

  const selectedSchemaName = isNonEmptyString(search.schema)
    ? buildSchemaName(instanceId, databaseId, search.schema)
    : undefined;

  const selectedSchemaQuery = useGetSchemaQuery(selectedSchemaName);

  const requestedSchema = schemas.find(
    (schema) => schema.name === search.schema
  );

  const fetchedRequestedSchema = schemaSummaryFromQuery(
    selectedSchemaQuery.data?.schema
  );

  const fallbackSchema = pickDefaultSchema(schemas);

  const requestedSchemaError =
    isNonEmptyString(search.schema) &&
    !requestedSchema &&
    selectedSchemaQuery.error
      ? selectedSchemaQuery.error
      : undefined;

  const schemaSearchNeedsReset = Boolean(
    fallbackSchema && isNotFoundError(requestedSchemaError)
  );

  const selectedSchemaError = schemaSearchNeedsReset
    ? undefined
    : requestedSchemaError;

  return {
    activeSchema: resolveActiveSchema({
      fallbackSchema,
      fetchedRequestedSchema,
      hasSchemaSearch: Boolean(search.schema),
      requestedSchema,
      selectedSchemaError,
      selectedSchemaQuery,
    }),
    schemaSearchNeedsReset,
    schemas,
    schemasQuery,
    selectedSchemaError,
  };
};

const useExplorerResourceState = ({
  activeSchema,
  databaseId,
  debouncedQuery,
  instanceId,
  listFilter,
  selection,
  tableListSort,
}: {
  activeSchema: SchemaSummary | null;
  databaseId: string;
  debouncedQuery: string;
  instanceId: string;
  listFilter: string | undefined;
  selection: ExplorerSelection;
  tableListSort: TableListSort;
}) => {
  const tablesQuery = useListTablesInfiniteQuery(
    tableListInput({
      activeSchema,
      databaseId,
      filter: listFilter,
      instanceId,
      tableListSort,
    }),
    { enabled: Boolean(activeSchema) }
  );

  const viewsQuery = useListViewsInfiniteQuery(
    viewListInput({ activeSchema, databaseId, filter: listFilter, instanceId }),
    { enabled: Boolean(activeSchema) }
  );

  const selectedResourceName = buildSelectedResourceName({
    activeSchema,
    databaseId,
    instanceId,
    selection,
  });

  const selectedTableQuery = useGetTableQuery(
    selectedTableName(selection, selectedResourceName)
  );

  const selectedViewResourceName = selectedViewName(
    selection,
    selectedResourceName
  );

  const selectedViewListQuery = useGetViewQuery(
    selectedViewResourceName,
    ViewView.BASIC
  );

  const selectedViewQuery = useGetViewQuery(
    selectedViewResourceName,
    ViewView.FULL
  );

  const rawTables = injectSelectedResource(
    queryPages(tablesQuery.data).flatMap((page) => page.tables),
    selectedTableQuery.data?.table,
    debouncedQuery
  );

  const rawViews = injectSelectedResource(
    queryPages(viewsQuery.data).flatMap((page) => page.views),
    selectedViewQuery.data?.view ?? selectedViewListQuery.data?.view,
    debouncedQuery
  );

  return {
    rawTables,
    rawViews,
    selectedTableQuery,
    selectedViewQuery,
    tables: tableSummaries(rawTables),
    tablesQuery,
    views: viewSummaries(rawViews),
    viewsQuery,
  };
};

const useSchemaOverviewState = ({
  activeSchema,
  databaseId,
  instanceId,
  selection,
}: {
  activeSchema: SchemaSummary | null;
  databaseId: string;
  instanceId: string;
  selection: ExplorerSelection;
}) => {
  const isSchemaOverview = selection.kind === "schema";

  const tablesQuery = useListTablesInfiniteQuery(
    tableListInput({ activeSchema, databaseId, instanceId }),
    { enabled: Boolean(activeSchema) && isSchemaOverview }
  );

  const viewsQuery = useListViewsInfiniteQuery(
    viewListInput({ activeSchema, databaseId, instanceId }),
    { enabled: Boolean(activeSchema) && isSchemaOverview }
  );

  const overviewTables = queryPages(tablesQuery.data).flatMap(
    (page) => page.tables
  );

  const overviewViews = queryPages(viewsQuery.data).flatMap(
    (page) => page.views
  );

  return {
    rawTables: overviewTables,
    rawViews: overviewViews,
    tables: tableSummaries(overviewTables),
    tablesQuery,
    views: viewSummaries(overviewViews),
    viewsQuery,
  };
};

const tableListInput = ({
  activeSchema,
  databaseId,
  filter,
  instanceId,
  tableListSort,
}: {
  activeSchema: SchemaSummary | null;
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
  tableListSort?: TableListSort | undefined;
}) =>
  activeSchema
    ? tablesForSchemaQueryInput({
        databaseId,
        filter,
        instanceId,
        orderBy: tableListSort
          ? tableListSortToOrderBy(tableListSort)
          : undefined,
        schemaId: activeSchema.id,
      })
    : undefined;

const viewListInput = ({
  activeSchema,
  databaseId,
  filter,
  instanceId,
}: {
  activeSchema: SchemaSummary | null;
  databaseId: string;
  filter?: string | undefined;
  instanceId: string;
}) =>
  activeSchema
    ? viewsForSchemaQueryInput({
        databaseId,
        filter,
        instanceId,
        schemaId: activeSchema.id,
      })
    : undefined;

const resolveActiveSchema = ({
  fallbackSchema,
  fetchedRequestedSchema,
  hasSchemaSearch,
  requestedSchema,
  selectedSchemaError,
  selectedSchemaQuery,
}: {
  fallbackSchema: SchemaSummary | null;
  fetchedRequestedSchema: SchemaSummary | null;
  hasSchemaSearch: boolean;
  requestedSchema: SchemaSummary | undefined;
  selectedSchemaError: unknown;
  selectedSchemaQuery: {
    isFetching: boolean;
    isLoading: boolean;
    error: unknown;
  };
}) => {
  const schemaRequestFailed = Boolean(selectedSchemaQuery.error);
  const schemaSelectionFailed = Boolean(selectedSchemaError);

  const isWaitingForRequestedSchema =
    hasSchemaSearch &&
    !requestedSchema &&
    !fetchedRequestedSchema &&
    !schemaRequestFailed &&
    (selectedSchemaQuery.isLoading || selectedSchemaQuery.isFetching);

  if (schemaSelectionFailed || isWaitingForRequestedSchema) {
    return null;
  }

  return requestedSchema ?? fetchedRequestedSchema ?? fallbackSchema;
};

const schemaSummaryFromQuery = (
  schema: { displayName: string; name: string; owner: string } | undefined
) => {
  if (!schema) {
    return null;
  }

  return {
    id: parseResourceLeafId(schema.name),
    name: schema.displayName || parseResourceLeafId(schema.name),
    owner: schema.owner,
  } satisfies SchemaSummary | null;
};

const isNotFoundError = (error: unknown) =>
  error instanceof ConnectError && error.code === Code.NotFound;

const tableSummaries = (
  rawTables: {
    displayName: string;
    name: string;
    rowCount: bigint;
    sizeBytes: bigint;
    tableType?: Table_TableType | undefined;
  }[]
) =>
  rawTables.map((table) => ({
    id: parseResourceLeafId(table.name),
    name: table.displayName || parseResourceLeafId(table.name),
    rowCount: table.rowCount,
    sizeBytes: table.sizeBytes,
    type: table.tableType ?? Table_TableType.UNSPECIFIED,
  }));

const viewSummaries = (
  rawViews: {
    displayName: string;
    name: string;
    rowCount: bigint;
    sizeBytes: bigint;
    viewType: View_ViewType;
  }[]
) =>
  rawViews.map((view) => ({
    id: parseResourceLeafId(view.name),
    name: view.displayName || parseResourceLeafId(view.name),
    rowCount: view.rowCount,
    sizeBytes: view.sizeBytes,
    type: view.viewType,
  }));

const itemsByCategory = (
  activeSchema: SchemaSummary | null,
  tables: TableSummary[],
  views: ViewSummary[]
) => {
  if (!activeSchema) {
    return null;
  }

  return {
    tables: getItemsForCategory("tables", tables, views),
    views: getItemsForCategory("views", tables, views),
  } satisfies Record<CategoryKey, ResourceItem[]>;
};

const viewListItems = (views: ViewSummary[]) =>
  views.map((view) => ({
    name: view.name,
    rowCount: view.rowCount,
    sizeBytes: view.sizeBytes,
    typeLabel: view.type === View_ViewType.MATERIALIZED ? "mat" : "view",
  }));

const flattenSchemaSummaries = (
  pages:
    | {
        schemas: {
          displayName: string;
          name: string;
          owner: string;
        }[];
      }[]
    | undefined
) => {
  if (!pages) {
    return [] satisfies SchemaSummary[];
  }

  const schemas: SchemaSummary[] = [];

  for (const page of pages) {
    for (const schema of page.schemas) {
      schemas.push({
        id: parseResourceLeafId(schema.name),
        name: schema.displayName || parseResourceLeafId(schema.name),
        owner: schema.owner,
      });
    }
  }

  return schemas;
};

export {
  itemsByCategory,
  useExplorerResourceState,
  useExplorerSchemaState,
  useSchemaOverviewState,
  viewListItems,
};
