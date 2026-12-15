import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useQueries, useQuery } from "@tanstack/react-query";
import { schemasForDatabaseQueryInput } from "@/hooks/api/schema";
import { tablesForSchemaQueryInput } from "@/hooks/api/table/list";
import { viewsForSchemaQueryInput } from "@/hooks/api/view/queries";
import { RESOURCE_QUERY_OPTIONS } from "@/lib/query/policy";
import type { ListSchemasResponse } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import { SchemaService } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import type { ListTablesResponse } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { TableService } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { ListViewsResponse } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { ViewService } from "@/protogen/querylane/console/v1alpha1/view_pb";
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
  inspectedTableCount: number;
  isLoading: boolean;
  schemas: StructureMapSchema[];
  tableCount: number;
  tables: StructureMapTable[];
  truncatedReason: string | null;
  views: StructureMapView[];
}

const fetchSchemas = async (
  transport: Transport,
  input: ReturnType<typeof schemasForDatabaseQueryInput>
) => await createClient(SchemaService, transport).listSchemas(input);

const fetchTables = async (
  transport: Transport,
  input: ReturnType<typeof tablesForSchemaQueryInput>
) => await createClient(TableService, transport).listTables(input);

const fetchViews = async (
  transport: Transport,
  input: ReturnType<typeof viewsForSchemaQueryInput>
) => await createClient(ViewService, transport).listViews(input);

const firstQueryError = (
  queries: {
    error: unknown;
  }[]
) => queries.find((query) => Boolean(query.error))?.error;

const tableResponsesHaveNextPage = (
  queries: QueryDataResult<ListTablesResponse>[]
) => queries.some((query) => Boolean(query.data?.nextPageToken));

const viewResponsesHaveNextPage = (
  queries: QueryDataResult<ListViewsResponse>[]
) => queries.some((query) => Boolean(query.data?.nextPageToken));

const structureMapTruncatedReason = ({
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
}) => {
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
};

const useStructureMapData = ({
  activeSchemaName,
  databaseId,
  detailScope,
  instanceId,
}: StructureMapDataInput) => {
  const transport = useTransport();
  const schemaInput = schemasForDatabaseQueryInput({ databaseId, instanceId });

  const schemasQuery = useQuery({
    queryFn: async () => await fetchSchemas(transport, schemaInput),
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
        queryFn: async () => await fetchTables(transport, input),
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
        queryFn: async () => await fetchViews(transport, input),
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
      queryFn: async () => await fetchTableMetadata(transport, table.name),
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
    (schemasQuery.isFetching && schemasQuery.isPending) ||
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
    inspectedTableCount: detailTables.length,
    isLoading,
    schemas,
    tableCount: rawTables.length,
    tables,
    truncatedReason: reason,
    views,
  } satisfies StructureMapDataResult;
};

export { useStructureMapData };
