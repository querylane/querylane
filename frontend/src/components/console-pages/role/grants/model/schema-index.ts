import { TYPE_UNIT } from "@/components/console-pages/role/grants/model/object-meta";
import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const DATABASE_SCOPE_SCHEMA = "database";

const BREAKDOWN_ORDER: GrantObjectType[] = [
  GrantObjectType.TABLE,
  GrantObjectType.VIEW,
  GrantObjectType.MATERIALIZED_VIEW,
  GrantObjectType.SEQUENCE,
  GrantObjectType.FOREIGN_TABLE,
  GrantObjectType.FUNCTION,
];

const databaseScopeBreakdownLabel = (group: SchemaGrantGroup) => {
  const parts: string[] = [];

  if (group.byType.has(GrantObjectType.DATABASE)) {
    parts.push("database-level grant");
  }

  const largeObjectCount =
    group.byType.get(GrantObjectType.LARGE_OBJECT)?.length ?? 0;

  if (largeObjectCount > 0) {
    parts.push(
      `${largeObjectCount.toLocaleString()} large object${largeObjectCount === 1 ? "" : "s"}`
    );
  }

  return parts.join(" · ");
};

const schemaScopeBreakdownLabel = (group: SchemaGrantGroup) => {
  const parts: string[] = [];

  for (const type of BREAKDOWN_ORDER) {
    const count = group.byType.get(type)?.length ?? 0;

    if (count === 0) {
      continue;
    }

    const unit = TYPE_UNIT[type] ?? "object";

    parts.push(`${count.toLocaleString()} ${unit}${count === 1 ? "" : "s"}`);
  }

  if (group.byType.has(GrantObjectType.SCHEMA)) {
    parts.push("schema-level grant");
  }

  return parts.join(" · ");
};

const groupBySchema = (objects: GrantedObject[]) => {
  const map = new Map<string, GrantedObject[]>();

  for (const object of objects) {
    const list = map.get(object.schemaName);

    if (list) {
      list.push(object);
    } else {
      map.set(object.schemaName, [object]);
    }
  }

  return [...map.entries()] satisfies [string, GrantedObject[]][];
};

interface SchemaGrantGroup {
  byType: Map<GrantObjectType, GrantedObject[]>;
  database: boolean;
  objects: GrantedObject[];
  schema: string;
  total: number;
}

const buildSchemaIndex = (objects: GrantedObject[]) => {
  const groups = new Map<string, SchemaGrantGroup>();

  const ensure = (schema: string, database: boolean) => {
    const key = JSON.stringify([database ? "database" : "schema", schema]);
    let group = groups.get(key);

    if (!group) {
      group = {
        byType: new Map<GrantObjectType, GrantedObject[]>(),
        database,
        objects: [],
        schema,
        total: 0,
      };

      groups.set(key, group);
    }

    return group;
  };

  for (const object of objects) {
    const isDatabaseScope =
      object.objectType === GrantObjectType.DATABASE ||
      object.objectType === GrantObjectType.LARGE_OBJECT;

    const schema = isDatabaseScope ? DATABASE_SCOPE_SCHEMA : object.schemaName;
    const group = ensure(schema, isDatabaseScope);

    group.objects.push(object);

    group.total += 1;

    const list = group.byType.get(object.objectType);

    if (list) {
      list.push(object);
    } else {
      group.byType.set(object.objectType, [object]);
    }
  }

  return [...groups.values()].toSorted((a, b) => {
    if (a.database !== b.database) {
      return a.database ? -1 : 1;
    }

    return 0;
  });
};

const schemaBreakdownLabel = (group: SchemaGrantGroup) => {
  if (group.database) {
    return databaseScopeBreakdownLabel(group);
  }

  return schemaScopeBreakdownLabel(group);
};

export type { SchemaGrantGroup };

export { buildSchemaIndex, groupBySchema, schemaBreakdownLabel };
