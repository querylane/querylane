"use client";

import type { RoleDetailViewProps } from "@/components/console-pages/role/detail/role-detail-model";
import type { AccessObjectType } from "@/features/database-visualization/access-map-model";
import { assertNever } from "@/lib/assert-never";
import {
  DefaultPrivilegeObjectType,
  GrantObjectType,
} from "@/protogen/querylane/console/v1alpha1/role_pb";

const grantObjectType: (type: GrantObjectType) => AccessObjectType | null = (
  type
) => {
  switch (type) {
    case GrantObjectType.DATABASE: {
      return "database";
    }
    case GrantObjectType.SCHEMA: {
      return "schema";
    }
    case GrantObjectType.TABLE: {
      return "table";
    }
    case GrantObjectType.VIEW: {
      return "view";
    }
    case GrantObjectType.MATERIALIZED_VIEW: {
      return "materialized_view";
    }
    case GrantObjectType.SEQUENCE: {
      return "sequence";
    }
    case GrantObjectType.FOREIGN_TABLE: {
      return "foreign_table";
    }
    case GrantObjectType.FUNCTION: {
      return "function";
    }
    case GrantObjectType.LARGE_OBJECT: {
      return "large_object";
    }
    case GrantObjectType.UNSPECIFIED: {
      return null;
    }
    default: {
      return assertNever(type);
    }
  }
};

const defaultObjectType: (
  type: DefaultPrivilegeObjectType
) => AccessObjectType | null = (type) => {
  switch (type) {
    case DefaultPrivilegeObjectType.TABLES: {
      return "tables";
    }
    case DefaultPrivilegeObjectType.SEQUENCES: {
      return "sequence";
    }
    case DefaultPrivilegeObjectType.FUNCTIONS: {
      return "function";
    }
    case DefaultPrivilegeObjectType.TYPES: {
      return "types";
    }
    case DefaultPrivilegeObjectType.SCHEMAS: {
      return "schema";
    }
    case DefaultPrivilegeObjectType.LARGE_OBJECTS: {
      return "large_objects";
    }
    case DefaultPrivilegeObjectType.UNSPECIFIED: {
      return null;
    }
    default: {
      return assertNever(type);
    }
  }
};

const directGrantRows = (props: RoleDetailViewProps) =>
  props.grantObjects.flatMap((object) => {
    const objectType = grantObjectType(object.objectType);

    if (objectType === null) {
      return [];
    }

    return object.privileges.map((privilege) => ({
      objectName: object.objectName,
      objectType,
      privilege: privilege.name,
      schemaName: object.schemaName,
      withGrantOption: privilege.grantable,
    }));
  });

const ownedObjectRows = (props: RoleDetailViewProps) =>
  props.ownedObjects.flatMap((object) => {
    const objectType = grantObjectType(object.objectType);

    if (objectType === null) {
      return [];
    }

    return [
      {
        objectName: object.objectName,
        objectType,
        privilege: "OWNER",
        schemaName: object.schemaName,
        withGrantOption: false,
      },
    ];
  });

const publicGrantRows = (props: RoleDetailViewProps) =>
  props.publicGrants.flatMap((grant) => {
    const objectType = grantObjectType(grant.objectType);

    if (objectType === null) {
      return [];
    }

    return [
      {
        objectName: grant.objectName,
        objectType,
        privilege: grant.privilege,
        schemaName: grant.schemaName,
        withGrantOption: grant.withGrantOption,
      },
    ];
  });

const defaultPrivilegeRows = (props: RoleDetailViewProps) =>
  props.defaultPrivileges.flatMap((privilege) => {
    const objectType = defaultObjectType(privilege.objectType);

    if (objectType === null) {
      return [];
    }

    return [
      {
        creatorRoleName: privilege.creatorRoleName,
        objectType,
        privilege: privilege.privilege,
        schemaName: privilege.schemaName,
        withGrantOption: privilege.withGrantOption,
      },
    ];
  });

export {
  defaultPrivilegeRows,
  directGrantRows,
  ownedObjectRows,
  publicGrantRows,
};
