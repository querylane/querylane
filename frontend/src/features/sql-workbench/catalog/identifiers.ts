import type { SqlRelation } from "@/features/sql-workbench/catalog/relation";
import { DEFAULT_SCHEMA } from "@/features/sql-workbench/catalog/relation";

const SAMPLE_ROW_LIMIT = 100;

const PLAIN_IDENTIFIER = /^[a-z_][a-z0-9_$]*$/u;

const RESERVED_WORDS = new Set([
  "all",
  "analyse",
  "analyze",
  "and",
  "any",
  "array",
  "as",
  "asc",
  "asymmetric",
  "authorization",
  "binary",
  "both",
  "case",
  "cast",
  "check",
  "collate",
  "collation",
  "column",
  "concurrently",
  "constraint",
  "create",
  "cross",
  "current_catalog",
  "current_date",
  "current_role",
  "current_schema",
  "current_time",
  "current_timestamp",
  "current_user",
  "default",
  "deferrable",
  "desc",
  "distinct",
  "do",
  "else",
  "end",
  "except",
  "false",
  "fetch",
  "for",
  "foreign",
  "freeze",
  "from",
  "full",
  "grant",
  "group",
  "having",
  "ilike",
  "in",
  "initially",
  "inner",
  "intersect",
  "into",
  "is",
  "isnull",
  "join",
  "lateral",
  "leading",
  "left",
  "like",
  "limit",
  "localtime",
  "localtimestamp",
  "natural",
  "not",
  "notnull",
  "null",
  "offset",
  "on",
  "only",
  "or",
  "order",
  "outer",
  "overlaps",
  "placing",
  "primary",
  "references",
  "returning",
  "right",
  "select",
  "session_user",
  "similar",
  "some",
  "symmetric",
  "system_user",
  "table",
  "tablesample",
  "then",
  "to",
  "trailing",
  "true",
  "union",
  "unique",
  "user",
  "using",
  "variadic",
  "verbose",
  "when",
  "where",
  "window",
  "with",
]);

/** Quotes an identifier only when PostgreSQL would otherwise misread it. */
const quoteIdentifier = (name: string) => {
  if (PLAIN_IDENTIFIER.test(name) && !RESERVED_WORDS.has(name)) {
    return name;
  }

  return `"${name.replaceAll('"', '""')}"`;
};

/**
 * Relations in the tab's default schema are inserted bare; anything else is
 * schema-qualified. With a chosen default schema the backend's search_path is
 * that schema alone, so even `public` relations need their prefix then.
 */
const qualifiedRelationName = (
  relation: SqlRelation,
  defaultSchema: string = DEFAULT_SCHEMA
) => {
  const name = quoteIdentifier(relation.name);

  return relation.schema === defaultSchema
    ? name
    : `${quoteIdentifier(relation.schema)}.${name}`;
};

const sampleStatement = (
  relation: SqlRelation,
  defaultSchema: string = DEFAULT_SCHEMA
) =>
  `SELECT *\nFROM ${qualifiedRelationName(relation, defaultSchema)}\nLIMIT ${SAMPLE_ROW_LIMIT};`;

export { qualifiedRelationName, quoteIdentifier, sampleStatement };
