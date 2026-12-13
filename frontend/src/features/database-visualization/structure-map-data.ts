import { createClient, type Transport } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useQueries, useQuery } from "@tanstack/react-query";
import { schemasForDatabaseQueryInput } from "@/hooks/api/schema";
import { tablesForSchemaQueryInput } from "@/hooks/api/table/list";
import { viewsForSchemaQueryInput } from "@/hooks/api/view/queries";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import {
  type ListSchemasResponse,
  SchemaService,
} from "@/protogen/querylane/console/v1alpha1/schema_pb";
import {
  type ListTablesResponse,
  TableService,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  type ListViewsResponse,
  ViewService,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import {
  schemaRows,
  schemasInMapScope,
  tableRows,
  viewRows,
} from "./structure/catalog-rows";
import type { QueryDataResult } from "./structure/query-cache";
import type {
  StructureMapSchema,
  StructureMapTable,
  StructureMapView,
} from "./structure/resources";
import {
  fetchTableMetadata,
  inspectableTables,
  structureTableRows,
} from "./structure/table-metadata";

interface StructureMapDataInput {
  activeSchemaName?: string | undefined;
  databaseId: string;
  detailScope: "all" | "selected-schema";
  instanceId: string;
}

interface StructureMapDataResult {
  error: unknown;
  hasPartialData: boolean;
  inspectedTableCount: number;
  isLoading: boolean;
  schemas: StructureMapSchema[];
  tableCount: number;
  tables: StructureMapTable[];
  truncatedReason: string | null;
  views: StructureMapView[];
}

function fetchSchemas(
  transport: Transport,
  input: ReturnType<typeof schemasForDatabaseQueryInput>
) {
  return createClient(SchemaService, transport).listSchemas(input);
}

function fetchTables(
  transport: Transport,
  input: ReturnType<typeof tablesForSchemaQueryInput>
) {
  return createClient(TableService, transport).listTables(input);
}

function fetchViews(
  transport: Transport,
  input: ReturnType<typeof viewsForSchemaQueryInput>
) {
  return createClient(ViewService, transport).listViews(input);
}

function firstQueryError(
  queries: {
    error: unknown;
  }[]
) {
  return queries.find((query) => Boolean(query.error))?.error;
}

function tableResponsesHaveNextPage(
  queries: QueryDataResult<ListTablesResponse>[]
) {
  return queries.some((query) => Boolean(query.data?.nextPageToken));
}

function viewResponsesHaveNextPage(
  queries: QueryDataResult<ListViewsResponse>[]
) {
  return queries.some((query) => Boolean(query.data?.nextPageToken));
}

function structureMapTruncatedReason({
  detailScope,
  inspectedTableCount,
  schemaResponse,
  tableResponses,
  totalInspectableTables,
  viewResponses,
}: {
  detailScope: "all" | "selected-schema";
  inspectedTableCount: number;
  schemaResponse: ListSchemasResponse | undefined;
  tableResponses: QueryDataResult<ListTablesResponse>[];
  totalInspectableTables: number;
  viewResponses: QueryDataResult<ListViewsResponse>[];
}) {
  if (
    detailScope === "all" &&
    typeof schemaResponse?.nextPageToken === "string" &&
    schemaResponse?.nextPageToken.length > 0
  ) {
    return "More schemas are available.";
  }

  if (
    tableResponsesHaveNextPage(tableResponses) ||
    viewResponsesHaveNextPage(viewResponses)
  ) {
    return "More tables or views are available.";
  }

  if (totalInspectableTables > inspectedTableCount) {
    return `Only ${inspectedTableCount} tables have column and constraint details loaded.`;
  }

  return null;
}

function useStructureMapData({
  activeSchemaName,
  databaseId,
  detailScope,
  instanceId,
}: StructureMapDataInput) {
  const transport = useTransport();
  const schemaInput = schemasForDatabaseQueryInput({ databaseId, instanceId });

  const schemasQuery = useQuery({
    queryFn: () => fetchSchemas(transport, schemaInput),
    queryKey: ["console", "database-map", "schemas", schemaInput] as const,
    ...RESOURCE_QUERY_OPTIONS.schemaList,
  });

  const schemas = schemasInMapScope({
    activeSchemaName,
    detailScope,
    schemas: schemaRows(schemasQuery.data),
  });

  const tableQueries = useQueries({
    queries: schemas.map((schema) => {
      const input = tablesForSchemaQueryInput({
        databaseId,
        instanceId,
        schemaId: schema.id,
      });

      return {
        enabled: schemasQuery.isSuccess,
        queryFn: () => fetchTables(transport, input),
        queryKey: ["console", "database-map", "tables", input] as const,
        ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      };
    }),
  });

  const viewQueries = useQueries({
    queries: schemas.map((schema) => {
      const input = viewsForSchemaQueryInput({
        databaseId,
        instanceId,
        schemaId: schema.id,
      });

      return {
        enabled: schemasQuery.isSuccess,
        queryFn: () => fetchViews(transport, input),
        queryKey: ["console", "database-map", "views", input] as const,
        ...RESOURCE_QUERY_OPTIONS.tableMetadata,
      };
    }),
  });

  const rawTables = tableRows(tableQueries);
  const views = viewRows(viewQueries);
  const detailTables = inspectableTables(rawTables);

  const detailQueries = useQueries({
    queries: detailTables.map((table) => ({
      enabled: tableQueries.every((query) => !query.isLoading),
      queryFn: () => fetchTableMetadata(transport, table.name),
      queryKey: [
        "console",
        "database-map",
        "table-metadata",
        table.name,
      ] as const,
      ...RESOURCE_QUERY_OPTIONS.tableMetadata,
    })),
  });

  const tables = structureTableRows({
    detailQueries,
    detailTables,
    rawTables,
  });

  const error =
    schemasQuery.error ??
    firstQueryError(tableQueries) ??
    firstQueryError(viewQueries) ??
    firstQueryError(detailQueries);

  const isLoading =
    schemasQuery.isLoading ||
    tableQueries.some((query) => query.isLoading) ||
    viewQueries.some((query) => query.isLoading) ||
    detailQueries.some((query) => query.isLoading);

  const reason = structureMapTruncatedReason({
    detailScope,
    inspectedTableCount: detailTables.length,
    schemaResponse: schemasQuery.data,
    tableResponses: tableQueries,
    totalInspectableTables: rawTables.length,
    viewResponses: viewQueries,
  });

  return {
    error,
    hasPartialData: reason !== undefined,
    inspectedTableCount: detailTables.length,
    isLoading,
    schemas,
    tableCount: rawTables.length,
    tables,
    truncatedReason: reason,
    views,
  } satisfies StructureMapDataResult;
}

export { useStructureMapData };
