import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useQuery } from "@tanstack/react-query";
import { TABLE_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { buildContainsFilter } from "@/lib/domain/aip-filter";
import { buildDatabaseName, buildSchemaName } from "@/lib/resources/names";
import { isNonEmptyString } from "@/lib/value-guards";
import { TableService } from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  ViewService,
  ViewView,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import type { CatalogObject } from "./model";
import { tableToObject, viewToObject } from "./objects";
import { fetchSchemasPage } from "./schemas";

const DEFAULT_SEARCH_LIMIT = 5;

const FILTERED_SEARCH_LIMIT = 10;

const fetchDatabaseCatalogSearch = async (
  transport: Transport,
  input: { databaseId: string; instanceId: string; query: string }
) => {
  const databaseName = buildDatabaseName(input.instanceId, input.databaseId);

  const schemasResponse = await fetchSchemasPage(transport, databaseName);

  const filter = buildContainsFilter("name", input.query);

  const limit = isNonEmptyString(filter)
    ? FILTERED_SEARCH_LIMIT
    : DEFAULT_SEARCH_LIMIT;

  const tableClient = createClient(TableService, transport);
  const viewClient = createClient(ViewService, transport);
  const objects: CatalogObject[] = [];

  const collectSchema = async (schemaIndex: number) => {
    const schema = schemasResponse.schemas[schemaIndex];

    if (!schema || objects.length >= limit) {
      return;
    }

    const schemaId = schema.displayName;

    const parent = buildSchemaName(
      input.instanceId,
      input.databaseId,
      schemaId
    );

    const request = {
      ...(isNonEmptyString(filter) ? { filter } : {}),
      orderBy: "name asc",
      pageSize: limit,
      parent,
    } as const;

    const [tables, views] = await Promise.all([
      tableClient.listTables({ ...request, readMask: TABLE_LIST_READ_MASK }),
      viewClient.listViews({ ...request, view: ViewView.BASIC }),
    ]);

    objects.push(
      ...tables.tables.map((table) => tableToObject(table, schemaId)),
      ...views.views.map((view) => viewToObject(view, schemaId))
    );

    await collectSchema(schemaIndex + 1);
  };

  await collectSchema(0);

  return { objects: objects.slice(0, limit) } satisfies {
    objects: CatalogObject[];
  };
};

export const useDatabaseCatalogSearchQuery = (input: {
  databaseId: string;
  enabled?: boolean;
  instanceId: string;
  query: string;
}) => {
  const transport = useTransport();
  const normalizedQuery = input.query.trim().toLowerCase();

  const queryCanRun =
    normalizedQuery.length === 0 || normalizedQuery.length >= 2;

  return useQuery({
    enabled:
      (input.enabled ?? true) &&
      queryCanRun &&
      Boolean(input.instanceId && input.databaseId),
    queryFn: async () =>
      await fetchDatabaseCatalogSearch(transport, {
        databaseId: input.databaseId,
        instanceId: input.instanceId,
        query: normalizedQuery,
      }),
    queryKey: [
      "console",
      "database-catalog-search",
      input.instanceId,
      input.databaseId,
      normalizedQuery,
    ] as const,
    staleTime: 60_000,
  });
};
