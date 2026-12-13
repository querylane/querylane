import { createClient, type Transport } from "@connectrpc/connect";
import { useTransport } from "@connectrpc/connect-query";
import { useQuery } from "@tanstack/react-query";
import { TABLE_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { normalizeEstimatedRowCount } from "@/lib/resources/format";
import { buildDatabaseName, buildSchemaName } from "@/lib/resources/names";
import type { Schema } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import { TableService } from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  ViewService,
  ViewView,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import type {
  CatalogObject,
  CatalogSchema,
  DatabaseCatalogResult,
} from "./model";
import { tableToObject, viewToObject } from "./objects";
import { CATALOG_SCHEMA_LIMIT, fetchSchemasPage } from "./schemas";

const CATALOG_PAGE_SIZE = 200;

const CATALOG_OBJECT_LIMIT = 1000;

const CATALOG_SCHEMA_CONCURRENCY = 4;

const ZERO_BYTES = 0n;

function fetchTablesPage(
  transport: Transport,
  parent: string,
  pageSize: number
) {
  const client = createClient(TableService, transport);

  return client.listTables({
    readMask: TABLE_LIST_READ_MASK,
    orderBy: "name asc",
    pageSize,
    parent,
  });
}

function fetchViewsPage(
  transport: Transport,
  parent: string,
  pageSize: number
) {
  const client = createClient(ViewService, transport);

  return client.listViews({
    view: ViewView.BASIC,
    orderBy: "name asc",
    pageSize,
    parent,
  });
}

function sumSizeBytes(objects: CatalogObject[]) {
  return objects.reduce((sum, object) => sum + object.sizeBytes, ZERO_BYTES);
}

function sumTableRows(objects: CatalogObject[]) {
  return objects.reduce((sum, object) => {
    if (object.kind !== "table") {
      return sum;
    }

    return sum + normalizeEstimatedRowCount(object.rowCount);
  }, 0);
}

async function fetchSchemaCatalog(
  transport: Transport,
  input: {
    databaseId: string;
    instanceId: string;
    maxObjects: number;
    schema: Schema;
  }
) {
  const schemaId = input.schema.displayName;
  const parent = buildSchemaName(input.instanceId, input.databaseId, schemaId);

  const [tablesResponse, viewsResponse] = await Promise.all([
    fetchTablesPage(transport, parent, input.maxObjects),
    fetchViewsPage(transport, parent, input.maxObjects),
  ]);

  const tables = tablesResponse.tables.map((table) =>
    tableToObject(table, schemaId)
  );

  const views = viewsResponse.views.map((view) => viewToObject(view, schemaId));

  const objects = [...tables, ...views]
    .toSorted((left, right) => Number(right.sizeBytes - left.sizeBytes))
    .slice(0, input.maxObjects);

  return {
    aggregate: {
      estimatedRows: sumTableRows(objects),
      isSystemSchema: input.schema.isSystemSchema,
      lastDdlTime: input.schema.lastDdlTime,
      name: input.schema.name,
      owner: input.schema.owner,
      schemaId,
      tableCount: objects.filter((object) => object.kind === "table").length,
      totalSizeBytes: sumSizeBytes(objects),
      viewCount: objects.filter((object) => object.kind === "view").length,
    },
    isPartial: Boolean(
      tablesResponse.nextPageToken ||
        viewsResponse.nextPageToken ||
        tables.length + views.length > input.maxObjects
    ),
    objects,
  } satisfies {
    aggregate: CatalogSchema;
    isPartial: boolean;
    objects: CatalogObject[];
  };
}

async function fetchDatabaseCatalog(
  transport: Transport,
  input: { databaseId: string; instanceId: string }
) {
  const schemasResponse = await fetchSchemasPage(
    transport,
    buildDatabaseName(input.instanceId, input.databaseId)
  );

  const availableSchemas = schemasResponse.schemas.slice(
    0,
    CATALOG_SCHEMA_LIMIT
  );

  const perSchema: Awaited<ReturnType<typeof fetchSchemaCatalog>>[] = [];

  let schemasPartial = Boolean(
    schemasResponse.nextPageToken ||
      schemasResponse.schemas.length > CATALOG_SCHEMA_LIMIT
  );

  let objectsPartial = schemasPartial;
  let nextSchemaIndex = 0;
  let remainingObjectCount = CATALOG_OBJECT_LIMIT;

  async function fetchNextSchema() {
    const schema = availableSchemas[nextSchemaIndex];

    if (!schema || remainingObjectCount === 0) {
      return;
    }

    nextSchemaIndex += 1;

    const reservedObjectCount = Math.min(
      CATALOG_PAGE_SIZE,
      remainingObjectCount
    );

    remainingObjectCount -= reservedObjectCount;

    const result = await fetchSchemaCatalog(transport, {
      databaseId: input.databaseId,
      instanceId: input.instanceId,
      maxObjects: reservedObjectCount,
      schema,
    });

    perSchema.push(result);

    remainingObjectCount += reservedObjectCount - result.objects.length;

    objectsPartial ||= result.isPartial;

    await fetchNextSchema();
  }

  await Promise.all(
    Array.from(
      {
        length: Math.min(CATALOG_SCHEMA_CONCURRENCY, availableSchemas.length),
      },
      fetchNextSchema
    )
  );

  const skippedSchemas = nextSchemaIndex < availableSchemas.length;

  schemasPartial ||= skippedSchemas;

  objectsPartial ||= skippedSchemas;

  const schemas = perSchema.map((entry) => entry.aggregate);
  const objects = perSchema.flatMap((entry) => entry.objects);

  return {
    coverage: {
      isPartial: objectsPartial || schemasPartial,
      objectLimit: CATALOG_OBJECT_LIMIT,
      objectsPartial,
      schemaLimit: CATALOG_SCHEMA_LIMIT,
      schemasPartial,
    },
    objects,
    schemas,
    syncMetadata: schemasResponse.syncMetadata,
    totals: {
      estimatedRows: sumTableRows(objects),
      schemaCount: schemas.length,
      tableCount: objects.filter((object) => object.kind === "table").length,
      totalSizeBytes: sumSizeBytes(objects),
      viewCount: objects.filter((object) => object.kind === "view").length,
    },
  } satisfies DatabaseCatalogResult;
}

export function useDatabaseCatalogQuery(input: {
  databaseId: string;
  enabled?: boolean;
  instanceId: string;
}) {
  const transport = useTransport();

  return useQuery({
    enabled:
      (input.enabled ?? true) && Boolean(input.instanceId && input.databaseId),
    queryFn: () =>
      fetchDatabaseCatalog(transport, {
        databaseId: input.databaseId,
        instanceId: input.instanceId,
      }),
    queryKey: [
      "console",
      "database-catalog",
      input.instanceId,
      input.databaseId,
    ] as const,
    staleTime: 60_000,
  });
}
