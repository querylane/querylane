import type { Completion } from "@codemirror/autocomplete";
import type { SQLNamespace } from "@codemirror/lang-sql";
import type { SqlRelation } from "@/features/sql-workbench/catalog/relation";
import {
  DEFAULT_SCHEMA,
  relationKey,
} from "@/features/sql-workbench/catalog/relation";
import { isNonEmptyString } from "@/lib/value-guards";

/**
 * Builds the CodeMirror SQL completion namespace from Querylane's catalog.
 *
 * Tables and views come from the database catalog. Columns are only known for
 * relations the editor text references (see `extractReferencedRelations`), so
 * the workbench does not have to fetch every column in the database up front.
 */

interface CompletionColumn {
  isPrimaryKey: boolean;
  name: string;
  type: string;
}

interface ReferencedRelation {
  name: string;
  schema: string;
}

type RelationIndex = ReadonlyMap<string, ReadonlySet<string>>;

const MAX_REFERENCED_RELATIONS = 12;
const COLUMN_BOOST = 3;
const RELATION_BOOST = 2;
const SCHEMA_BOOST = 1;
const MEMBER_ACCESS = ["."];
const RELATION_KEYWORDS = ["from", "join", "update", "into", "only"].join("|");

const RELATION_POSITION_PATTERN = new RegExp(
  `\\b(?:${RELATION_KEYWORDS})\\s+[\\w$".]*$`,
  "iu"
);

const RELATION_REFERENCE_PATTERN = new RegExp(
  `\\b(?:${RELATION_KEYWORDS})\\s+("[^"]+"|[A-Za-z_][\\w$]*)(?:\\s*\\.\\s*("[^"]+"|[A-Za-z_][\\w$]*))?`,
  "giu"
);

const RESERVED_AFTER_KEYWORD = new Set([
  "lateral",
  "only",
  "select",
  "unnest",
  "values",
]);

const unquoteIdentifier = (identifier: string) => {
  if (identifier.startsWith('"') && identifier.endsWith('"')) {
    return identifier.slice(1, -1).replaceAll('""', '"');
  }

  return identifier.toLowerCase();
};

const indexRelations = (relations: readonly SqlRelation[]) => {
  const bySchema = new Map<string, Set<string>>();

  for (const relation of relations) {
    const names = bySchema.get(relation.schema) ?? new Set<string>();

    names.add(relation.name);

    bySchema.set(relation.schema, names);
  }

  return bySchema;
};

const resolveQualified = (
  index: RelationIndex,
  schema: string,
  name: string
) => (index.get(schema)?.has(name) === true ? { name, schema } : null);

const resolveUnqualified = (
  index: RelationIndex,
  name: string,
  defaultSchema: string
) => {
  if (index.get(defaultSchema)?.has(name) === true) {
    return { name, schema: defaultSchema } satisfies ReferencedRelation | null;
  }

  for (const [schema, names] of index) {
    if (names.has(name)) {
      return { name, schema } satisfies ReferencedRelation | null;
    }
  }

  return null;
};

const resolveReference = (
  index: RelationIndex,
  match: RegExpExecArray,
  defaultSchema: string
) => {
  const [, first = "", second] = match;
  const firstName = unquoteIdentifier(first);

  if (isNonEmptyString(second)) {
    return resolveQualified(index, firstName, unquoteIdentifier(second));
  }

  if (RESERVED_AFTER_KEYWORD.has(firstName)) {
    return null;
  }

  return resolveUnqualified(index, firstName, defaultSchema);
};

/**
 * Finds relation names mentioned after FROM/JOIN/UPDATE/INTO and resolves
 * them against the catalog. Unqualified names prefer the tab's default schema
 * (`public` unless chosen), then the first schema that has a relation with
 * that name.
 */
const extractReferencedRelations = (
  text: string,
  relations: readonly SqlRelation[],
  defaultSchema: string = DEFAULT_SCHEMA
) => {
  const index = indexRelations(relations);
  const found = new Map<string, ReferencedRelation>();

  for (const match of text.matchAll(RELATION_REFERENCE_PATTERN)) {
    const resolved = resolveReference(index, match, defaultSchema);

    if (resolved) {
      found.set(relationKey(resolved), resolved);
    }

    if (found.size >= MAX_REFERENCED_RELATIONS) {
      break;
    }
  }

  return [...found.values()] satisfies ReferencedRelation[];
};

/**
 * True when the text before the cursor is a relation reference in progress,
 * e.g. `FROM cr` or `JOIN crm.`; false once an alias or a space follows.
 */
const isRelationPosition = (textBeforeCursor: string) =>
  RELATION_POSITION_PATTERN.test(textBeforeCursor);

const columnCompletion = (column: CompletionColumn) =>
  ({
    boost: COLUMN_BOOST,
    detail: column.type,
    label: column.name,
    type: column.isPrimaryKey ? "primary-key" : "column",
  }) satisfies Completion;

const relationType = (relation: SqlRelation) => {
  if (relation.kind === "table") {
    return "table";
  }

  return relation.isMaterialized ? "materialized-view" : "view";
};

const relationCompletion = (relation: SqlRelation) => {
  const type = relationType(relation);

  return {
    boost: RELATION_BOOST,
    commitCharacters: MEMBER_ACCESS,
    detail: type.replace("-", " "),
    label: relation.name,
    type,
  } satisfies Completion;
};

/**
 * Builds the namespace consumed by `@codemirror/lang-sql`. Every schema maps
 * to its relations; relations keep their own completion (icon, kind, `.` to
 * continue) and list their columns once those have been fetched.
 */
const buildCompletionNamespace = ({
  columns,
  relations,
}: {
  columns: ReadonlyMap<string, readonly CompletionColumn[]>;
  relations: readonly SqlRelation[];
}) => {
  const namespace: Record<
    string,
    { children: Record<string, SQLNamespace>; self: Completion }
  > = {};

  for (const relation of relations) {
    let schema = namespace[relation.schema];

    if (!schema) {
      schema = {
        children: {},
        self: {
          boost: SCHEMA_BOOST,
          commitCharacters: MEMBER_ACCESS,
          detail: "schema",
          label: relation.schema,
          type: "namespace",
        },
      };

      namespace[relation.schema] = schema;
    }

    schema.children[relation.name] = {
      children: (columns.get(relationKey(relation)) ?? []).map((value) =>
        columnCompletion(value)
      ),
      self: relationCompletion(relation),
    };
  }

  return namespace satisfies SQLNamespace;
};

export type { CompletionColumn, ReferencedRelation };

export {
  buildCompletionNamespace,
  extractReferencedRelations,
  isRelationPosition,
};
