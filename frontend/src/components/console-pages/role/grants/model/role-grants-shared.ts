import type { ObjectGrant } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

interface GrantedObject {
  grantors: string[];
  key: string;
  objectName: string;
  objectType: GrantObjectType;
  privileges: {
    grantable: boolean;
    name: string;
  }[];
  schemaName: string;
}

const aggregateGrants = (grants: ObjectGrant[]) => {
  const objects = new Map<string, GrantedObject>();
  const grantorsByObject = new Map<string, Set<string>>();

  for (const grant of grants) {
    const key = JSON.stringify([
      grant.objectType,
      grant.schemaName,
      grant.objectName,
    ]);

    let object = objects.get(key);

    if (!object) {
      object = {
        grantors: [],
        key,
        objectName: grant.objectName,
        objectType: grant.objectType,
        privileges: [],
        schemaName: grant.schemaName,
      };

      objects.set(key, object);

      grantorsByObject.set(key, new Set());
    }

    object.privileges.push({
      grantable: grant.withGrantOption,
      name: grant.privilege,
    });

    const grantors = grantorsByObject.get(key);

    if (!(grant.grantor && grantors && !grantors.has(grant.grantor))) {
      continue;
    }

    grantors.add(grant.grantor);

    object.grantors.push(grant.grantor);
  }

  return [...objects.values()] satisfies GrantedObject[];
};

const objectDisplayName = (object: GrantedObject) => {
  if (object.objectType === GrantObjectType.SCHEMA) {
    return object.schemaName;
  }

  if (object.objectType === GrantObjectType.DATABASE || !object.schemaName) {
    return object.objectName;
  }

  return `${object.schemaName}.${object.objectName}`;
};

const dedupePrivileges = (
  privileges: {
    grantable: boolean;
    name: string;
  }[]
) => {
  const map = new Map<string, boolean>();

  for (const privilege of privileges) {
    map.set(
      privilege.name,
      (map.get(privilege.name) ?? false) || privilege.grantable
    );
  }

  return [...map.entries()].map(([name, grantable]) => ({ grantable, name }));
};

const objectMatchesFilters = ({
  object,
  needle,
  grantOnly,
  activePrivs,
}: {
  object: GrantedObject;
  needle: string;
  grantOnly: boolean;
  activePrivs: string[];
}) => {
  if (needle && !objectDisplayName(object).toLowerCase().includes(needle)) {
    return false;
  }

  if (grantOnly && object.privileges.every((p) => !p.grantable)) {
    return false;
  }

  if (
    activePrivs.some((name) => object.privileges.every((p) => p.name !== name))
  ) {
    return false;
  }

  return true;
};

export type { GrantedObject };

export {
  aggregateGrants,
  dedupePrivileges,
  objectDisplayName,
  objectMatchesFilters,
};
