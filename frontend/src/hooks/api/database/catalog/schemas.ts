import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import { SCHEMA_LIST_READ_MASK } from "@/hooks/api/catalog-list-projection";
import { SchemaService } from "@/protogen/querylane/console/v1alpha1/schema_pb";

export const CATALOG_SCHEMA_LIMIT = 100;

export const fetchSchemasPage = async (
  transport: Transport,
  parent: string
) => {
  const client = createClient(SchemaService, transport);

  return await client.listSchemas({
    readMask: SCHEMA_LIST_READ_MASK,
    orderBy: "name asc",
    pageSize: CATALOG_SCHEMA_LIMIT,
    parent,
  });
};
