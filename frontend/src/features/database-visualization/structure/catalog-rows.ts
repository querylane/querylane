import { assertNever } from "@/lib/assert-never";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { isNonEmptyString } from "@/lib/value-guards";
import type { ListSchemasResponse } from "@/protogen/querylane/console/v1alpha1/schema_pb";
import type {
  ListTablesResponse,
  Table,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import type {
  ListViewsResponse,
  View,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import { View_ViewType } from "@/protogen/querylane/console/v1alpha1/view_pb";
import type { QueryDataResult } from "./query-cache";
import { queryDataIdentityKey, rememberDerived } from "./query-cache";
import type { StructureMapSchema, StructureMapView } from "./resources";

const TABLE_SCHEMA_PATTERN = /\/schemas\/(?<capture1>[^/]+)\/tables\//u;
const VIEW_SCHEMA_PATTERN = /\/schemas\/(?<capture1>[^/]+)\/views\//u;

const EMPTY_SCHEMAS: StructureMapSchema[] = [];

const EMPTY_VIEWS: StructureMapView[] = [];

const schemaRowsCache = new WeakMap<
  ListSchemasResponse,
  StructureMapSchema[]
>();

const scopedSchemaRowsCache = new WeakMap<
  StructureMapSchema[],
  Map<string, StructureMapSchema[]>
>();

const tableRowsCache = new Map<string, Table[]>();
const viewRowsCache = new Map<string, StructureMapView[]>();

const schemaRows = (response: ListSchemasResponse | undefined) => {
  if (!response) {
    return EMPTY_SCHEMAS;
  }

  const cached = schemaRowsCache.get(response);

  if (cached) {
    return cached;
  }

  const rows = response.schemas.map((schema) => ({
    id: parseResourceLeafId(schema.name),
    name: schema.displayName || parseResourceLeafId(schema.name),
    owner: schema.owner,
  }));

  schemaRowsCache.set(response, rows);

  return rows;
};

const tableSchemaName = (table: Table) => {
  const match = TABLE_SCHEMA_PATTERN.exec(table.name);

  return match?.[1] ?? "";
};

const viewSchemaName = (view: View) => {
  const match = VIEW_SCHEMA_PATTERN.exec(view.name);

  return match?.[1] ?? "";
};

const tableRows = (queries: QueryDataResult<ListTablesResponse>[]) => {
  const key = queryDataIdentityKey(queries);
  const cached = tableRowsCache.get(key);

  if (cached) {
    return cached;
  }

  const rows = queries.flatMap((query) => query.data?.tables ?? []);

  return rememberDerived(tableRowsCache, key, rows);
};

const viewRows = (queries: QueryDataResult<ListViewsResponse>[]) => {
  const key = queryDataIdentityKey(queries);
  const cached = viewRowsCache.get(key);

  if (cached) {
    return cached;
  }

  const rows = queries.flatMap(
    (query) => query.data?.views.map(viewMapRow) ?? EMPTY_VIEWS
  );

  return rememberDerived(viewRowsCache, key, rows);
};

const viewTypeLabel = (viewType: View_ViewType) => {
  switch (viewType) {
    case View_ViewType.MATERIALIZED: {
      return "materialized";
    }
    case View_ViewType.STANDARD:
    case View_ViewType.UNSPECIFIED: {
      return "standard";
    }
    default: {
      return assertNever(viewType);
    }
  }
};

const viewMapRow = (view: View) =>
  ({
    comment: view.comment,
    owner: view.owner,
    schemaName: viewSchemaName(view),
    viewName: view.displayName || parseResourceLeafId(view.name),
    viewType: viewTypeLabel(view.viewType),
  }) satisfies StructureMapView;

const schemasInMapScope = ({
  activeSchemaName,
  detailScope,
  schemas,
}: {
  activeSchemaName?: string | undefined;
  detailScope: "all" | "selected-schema";
  schemas: StructureMapSchema[];
}) => {
  if (detailScope === "all" || !isNonEmptyString(activeSchemaName)) {
    return schemas;
  }

  const cacheKey = `${detailScope}:${activeSchemaName}`;
  const scopeCache = scopedSchemaRowsCache.get(schemas);
  const cached = scopeCache?.get(cacheKey);

  if (cached) {
    return cached;
  }

  const selectedSchemas = schemas.filter(
    (schema) =>
      schema.id === activeSchemaName || schema.name === activeSchemaName
  );

  const scopedSchemas = selectedSchemas.length > 0 ? selectedSchemas : schemas;
  const nextScopeCache = scopeCache ?? new Map<string, StructureMapSchema[]>();

  nextScopeCache.set(cacheKey, scopedSchemas);

  if (!scopeCache) {
    scopedSchemaRowsCache.set(schemas, nextScopeCache);
  }

  return scopedSchemas;
};

export { schemaRows, schemasInMapScope, tableRows, tableSchemaName, viewRows };
