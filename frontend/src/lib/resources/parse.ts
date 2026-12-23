import { isNonEmptyString } from "@/lib/value-guards";

interface QualifiedTableName {
  schema: string;
  table: string;
}

interface QualifiedRelationName {
  relation: string;
  schema: string;
}

const TABLE_RESOURCE_NAME_PATTERN =
  /^instances\/[^/]+\/databases\/[^/]+\/schemas\/(?<capture1>[^/]+)\/tables\/(?<capture2>[^/]+)$/u;

const RELATION_RESOURCE_NAME_PATTERN =
  /^instances\/[^/]+\/databases\/[^/]+\/schemas\/(?<capture1>[^/]+)\/(?:tables|views)\/(?<capture2>[^/]+)$/u;

const decodeResourceSegment = (segment: string) =>
  segment.replaceAll("%2F", "/").replaceAll("%25", "%");

const splitResourceName = (name: string) =>
  name.split("/").filter((segment) => segment.length > 0);

export const parseResourceLeafId = (name: string) => {
  const segments = splitResourceName(name);

  return decodeResourceSegment(segments.at(-1) ?? name);
};

export const parseTableQualifiedName = (name: string) => {
  const parsed = tryParseTableQualifiedName(name);

  if (!parsed) {
    throw new Error(`invalid table resource name: ${name}`);
  }

  return parsed;
};

export const parseRelationQualifiedName = (name: string) => {
  const parsed = tryParseRelationQualifiedName(name);

  if (!parsed) {
    throw new Error(`invalid table or view resource name: ${name}`);
  }

  return parsed;
};

export const tryParseRelationQualifiedName = (name: string) => {
  const [, schema, relation] = RELATION_RESOURCE_NAME_PATTERN.exec(name) ?? [];

  return isNonEmptyString(schema) && isNonEmptyString(relation)
    ? ({
        schema: decodeResourceSegment(schema),
        relation: decodeResourceSegment(relation),
      } satisfies QualifiedRelationName)
    : undefined;
};

export const tryParseTableQualifiedName = (name: string) => {
  const [, schema, table] = TABLE_RESOURCE_NAME_PATTERN.exec(name) ?? [];

  return isNonEmptyString(schema) && isNonEmptyString(table)
    ? ({
        schema: decodeResourceSegment(schema),
        table: decodeResourceSegment(table),
      } satisfies QualifiedTableName)
    : undefined;
};

export type { QualifiedTableName };
