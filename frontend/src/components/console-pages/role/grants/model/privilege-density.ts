import type { GrantedObject } from "@/components/console-pages/role/grants/model/role-grants-shared";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const RELATION_PRIVILEGES = [
  "SELECT",
  "INSERT",
  "UPDATE",
  "DELETE",
  "TRUNCATE",
  "REFERENCES",
  "TRIGGER",
];

const GRANT_VOCAB: Partial<Record<GrantObjectType, string[]>> = {
  [GrantObjectType.DATABASE]: ["CONNECT", "CREATE", "TEMPORARY"],
  [GrantObjectType.SCHEMA]: ["USAGE", "CREATE"],
  [GrantObjectType.TABLE]: RELATION_PRIVILEGES,
  [GrantObjectType.VIEW]: RELATION_PRIVILEGES,
  [GrantObjectType.MATERIALIZED_VIEW]: RELATION_PRIVILEGES,
  [GrantObjectType.FOREIGN_TABLE]: RELATION_PRIVILEGES,
  [GrantObjectType.SEQUENCE]: ["USAGE", "SELECT", "UPDATE"],
  [GrantObjectType.FUNCTION]: ["EXECUTE"],
  [GrantObjectType.LARGE_OBJECT]: ["SELECT", "UPDATE"],
};

const addObjectPrivilegeCounts = (
  counts: Record<string, number>,
  object: GrantedObject
) => {
  const seen = new Set<string>();

  for (const privilege of object.privileges) {
    if (seen.has(privilege.name)) {
      continue;
    }

    seen.add(privilege.name);

    if (privilege.name in counts) {
      counts[privilege.name] = (counts[privilege.name] ?? 0) + 1;
    }
  }
};

const columnsFor = (type: GrantObjectType, objects: GrantedObject[]) => {
  const columns = [...(GRANT_VOCAB[type] ?? [])];
  const columnSet = new Set(columns);

  for (const object of objects) {
    for (const privilege of object.privileges) {
      if (columnSet.has(privilege.name)) {
        continue;
      }

      columnSet.add(privilege.name);

      columns.push(privilege.name);
    }
  }

  return columns;
};

const densityCounts = (objects: GrantedObject[], columns: string[]) => {
  const counts = Object.fromEntries(columns.map((column) => [column, 0]));

  for (const object of objects) {
    addObjectPrivilegeCounts(counts, object);
  }

  return counts;
};

type PillState = "held" | "full" | "partial" | "none";

const densityState = (count: number, total: number) => {
  if (count === 0) {
    return "none";
  }

  if (count >= total) {
    return "full";
  }

  return "partial";
};

export type { PillState };

export { columnsFor, densityCounts, densityState };
