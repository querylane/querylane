import { assertNever } from "@/lib/assert-never";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

type RolesAccessMapObjectKind =
  | "database"
  | "foreign table"
  | "function"
  | "large object"
  | "materialized view"
  | "schema"
  | "sequence"
  | "table"
  | "view";

interface RolesAccessMapObjectNode {
  databaseId: string;
  id: string;
  kind: RolesAccessMapObjectKind;
  subtitle: string;
  title: string;
}

const grantObjectKind = (type: GrantObjectType) => {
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
      return "materialized view";
    }
    case GrantObjectType.SEQUENCE: {
      return "sequence";
    }
    case GrantObjectType.FOREIGN_TABLE: {
      return "foreign table";
    }
    case GrantObjectType.FUNCTION: {
      return "function";
    }
    case GrantObjectType.LARGE_OBJECT: {
      return "large object";
    }
    case GrantObjectType.UNSPECIFIED: {
      return null;
    }
    default: {
      return assertNever(type);
    }
  }
};

const grantObjectTitle = (input: {
  databaseName: string;
  objectName: string;
  objectType: GrantObjectType;
  schemaName: string;
}) => {
  if (input.objectType === GrantObjectType.DATABASE) {
    return input.objectName || input.databaseName;
  }

  if (input.objectType === GrantObjectType.SCHEMA) {
    return input.schemaName || input.objectName || input.databaseName;
  }

  return input.objectName || input.schemaName || input.databaseName;
};

const grantObjectKey = (input: {
  databaseId: string;
  objectName: string;
  objectType: GrantObjectType;
  schemaName: string;
}) => {
  const kind = grantObjectKind(input.objectType);

  if (kind === null) {
    return null;
  }

  const objectLabel = grantObjectTitle({
    databaseName: input.databaseId,
    objectName: input.objectName,
    objectType: input.objectType,
    schemaName: input.schemaName,
  });

  const qualified =
    input.schemaName && input.objectType !== GrantObjectType.SCHEMA
      ? `${input.schemaName}.${objectLabel}`
      : objectLabel;

  return `object:${kind}:${input.databaseId}:${qualified}`;
};

const objectSubtitle = (input: {
  databaseName: string;
  kind: RolesAccessMapObjectKind;
  schemaName: string;
}) => {
  if (input.kind === "database") {
    return "database";
  }

  if (input.kind === "schema") {
    return `schema · ${input.databaseName}`;
  }

  if (input.schemaName) {
    return `${input.kind} · ${input.schemaName}`;
  }

  return `${input.kind} · ${input.databaseName}`;
};

const addObjectNode = (
  objectsById: Map<string, RolesAccessMapObjectNode>,
  input: {
    databaseId: string;
    databaseName: string;
    objectName: string;
    objectType: GrantObjectType;
    schemaName: string;
  }
) => {
  const kind = grantObjectKind(input.objectType);
  const id = grantObjectKey(input);

  if (kind === null || id === null) {
    return null;
  }

  if (!objectsById.has(id)) {
    objectsById.set(id, {
      databaseId: input.databaseId,
      id,
      kind,
      subtitle: objectSubtitle({
        databaseName: input.databaseName,
        kind,
        schemaName: input.schemaName,
      }),
      title: grantObjectTitle(input),
    });
  }

  return id;
};

export type { RolesAccessMapObjectNode };

export { addObjectNode };
