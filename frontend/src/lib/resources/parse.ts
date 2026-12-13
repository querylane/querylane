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

function decodeResourceSegment(segment: string) {
  return segment.replaceAll("%2F", "/").replaceAll("%25", "%");
}

function splitResourceName(name: string) {
  return name.split("/").filter((segment) => segment.length > 0);
}

export function parseResourceLeafId(name: string) {
  const segments = splitResourceName(name);

  return decodeResourceSegment(segments.at(-1) ?? name);
}

export function parseTableQualifiedName(name: string) {
  const parsed = tryParseTableQualifiedName(name);

  if (!parsed) {
    throw new Error(`invalid table resource name: ${name}`);
  }

  return parsed;
}

export function parseRelationQualifiedName(name: string) {
  const parsed = tryParseRelationQualifiedName(name);

  if (!parsed) {
    throw new Error(`invalid table or view resource name: ${name}`);
  }

  return parsed;
}

export function tryParseRelationQualifiedName(name: string) {
  const match = RELATION_RESOURCE_NAME_PATTERN.exec(name);

  if (
    !(
      isNonEmptyString(match?.[1]) &&
      typeof match[2] === "string" &&
      match[2].length > 0
    )
  ) {
    return undefined;
  }

  return {
    relation: decodeResourceSegment(match[2]),
    schema: decodeResourceSegment(match[1]),
  } satisfies QualifiedRelationName | undefined;
}

export function tryParseTableQualifiedName(name: string) {
  const match = TABLE_RESOURCE_NAME_PATTERN.exec(name);

  if (
    !(
      isNonEmptyString(match?.[1]) &&
      typeof match[2] === "string" &&
      match[2].length > 0
    )
  ) {
    return undefined;
  }

  return {
    schema: decodeResourceSegment(match[1]),
    table: decodeResourceSegment(match[2]),
  } satisfies QualifiedTableName | undefined;
}

export type { QualifiedTableName };
