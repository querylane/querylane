import type { RoleDefaultPrivilege } from "@/protogen/querylane/console/v1alpha1/role_pb";
import { DefaultPrivilegeObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const DEFAULT_PRIV_OBJECT_LABEL: Record<DefaultPrivilegeObjectType, string> = {
  [DefaultPrivilegeObjectType.UNSPECIFIED]: "objects",
  [DefaultPrivilegeObjectType.TABLES]: "tables",
  [DefaultPrivilegeObjectType.SEQUENCES]: "sequences",
  [DefaultPrivilegeObjectType.FUNCTIONS]: "functions",
  [DefaultPrivilegeObjectType.TYPES]: "types",
  [DefaultPrivilegeObjectType.SCHEMAS]: "schemas",
  [DefaultPrivilegeObjectType.LARGE_OBJECTS]: "large objects",
};

interface DefaultPrivilegeRule {
  creatorRoleName: string;
  key: string;
  objectType: DefaultPrivilegeObjectType;
  privileges: {
    grantable: boolean;
    name: string;
  }[];
  schemaName: string;
}

const groupDefaultPrivileges = (rows: RoleDefaultPrivilege[]) => {
  const rules = new Map<string, DefaultPrivilegeRule>();

  for (const row of rows) {
    const key = JSON.stringify([
      row.creatorRoleName,
      row.objectType,
      row.schemaName,
    ]);

    let rule = rules.get(key);

    if (!rule) {
      rule = {
        creatorRoleName: row.creatorRoleName,
        key,
        objectType: row.objectType,
        privileges: [],
        schemaName: row.schemaName,
      };

      rules.set(key, rule);
    }

    rule.privileges.push({
      grantable: row.withGrantOption,
      name: row.privilege,
    });
  }

  return [...rules.values()] satisfies DefaultPrivilegeRule[];
};

export type { DefaultPrivilegeRule };

export { DEFAULT_PRIV_OBJECT_LABEL, groupDefaultPrivileges };
