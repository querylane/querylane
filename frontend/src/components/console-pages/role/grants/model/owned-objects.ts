import { EXAMPLE_LIMIT } from "@/components/console-pages/role/grants/model/group-options";
import { getObjectTypeLabel } from "@/components/console-pages/role/grants/model/object-meta";
import type { OwnedObject } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const presentOwnedStat = (type: GrantObjectType, names: string[]) => {
  const extra = names.length - EXAMPLE_LIMIT;

  const examples =
    names.slice(0, EXAMPLE_LIMIT).join(", ") + (extra > 0 ? ` +${extra}` : "");

  return {
    count: names.length,
    examples,
    label: `${getObjectTypeLabel(type).toLowerCase()}${names.length === 1 ? "" : "s"}`,
    type,
  } satisfies OwnedStat;
};

const OWNED_TYPE_ORDER: GrantObjectType[] = [
  GrantObjectType.DATABASE,
  GrantObjectType.SCHEMA,
  GrantObjectType.TABLE,
  GrantObjectType.VIEW,
  GrantObjectType.MATERIALIZED_VIEW,
  GrantObjectType.SEQUENCE,
  GrantObjectType.FOREIGN_TABLE,
  GrantObjectType.FUNCTION,
  GrantObjectType.LARGE_OBJECT,
];

const ownedObjectName = (object: OwnedObject) => {
  if (
    object.objectType === GrantObjectType.SCHEMA ||
    object.objectType === GrantObjectType.DATABASE
  ) {
    return object.schemaName || object.objectName;
  }

  return object.objectName;
};

interface OwnedStat {
  count: number;
  examples: string;
  label: string;
  type: GrantObjectType;
}

const ownedStats = (objects: OwnedObject[]) => {
  const byType = new Map<GrantObjectType, string[]>();

  for (const object of objects) {
    const list = byType.get(object.objectType);
    const name = ownedObjectName(object);

    if (list) {
      list.push(name);
    } else {
      byType.set(object.objectType, [name]);
    }
  }

  const stats: OwnedStat[] = [];

  for (const type of OWNED_TYPE_ORDER) {
    if (!byType.has(type)) {
      continue;
    }

    stats.push(presentOwnedStat(type, byType.get(type) ?? []));
  }

  return stats;
};

export type { OwnedStat };

export { OWNED_TYPE_ORDER, ownedObjectName, ownedStats };
