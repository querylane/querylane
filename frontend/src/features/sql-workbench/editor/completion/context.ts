import type { Completion } from "@codemirror/autocomplete";
import { snippetCompletion } from "@codemirror/autocomplete";
import type { SqlRelation } from "@/features/sql-workbench/catalog/relation";
import { relationKey } from "@/features/sql-workbench/catalog/relation";
import type {
  CompletionColumn,
  ReferencedRelation,
} from "@/features/sql-workbench/editor/completion/namespace";
import { splitSqlStatements } from "@/features/sql-workbench/editor/statements";

/**
 * Where the cursor sits inside a statement, which decides what is worth
 * suggesting:
 * - `statement`: nothing typed yet but (part of) the first keyword.
 * - `expression`: a column list or condition (SELECT, WHERE, ON, HAVING,
 *   GROUP/ORDER BY, SET, RETURNING): columns, functions, operators.
 * - `relation`: after FROM/JOIN/UPDATE/INTO: tables and clause keywords.
 * - `alias`: right after AS: the user is naming something, suggest nothing.
 * - `other`: LIMIT/OFFSET and similar: clause keywords only.
 */
type CompletionClause =
  "alias" | "expression" | "other" | "relation" | "statement";

const STRING_OR_COMMENT_PATTERN =
  /'(?:[^']|'')*'?|"(?:[^"]|"")*"?|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/gu;

const CLOSED_GROUP_PATTERN = /\([^()]*\)/gu;

const CLAUSE_KEYWORD_PATTERN =
  /\b(?<capture1>select|from|join|where|on|having|group\s+by|order\s+by|partition\s+by|limit|offset|update|into|set|values|returning|as|with)\b/giu;

const PARTIAL_WORD_PATTERN = /[\w$]*$/u;

const EXPRESSION_CLAUSES = new Set([
  "group by",
  "having",
  "on",
  "order by",
  "partition by",
  "returning",
  "select",
  "set",
  "values",
  "where",
]);

const RELATION_CLAUSES = new Set(["from", "into", "join", "update"]);

const normalizeBeforeCursor = (textBefore: string) => {
  let text = textBefore.replaceAll(STRING_OR_COMMENT_PATTERN, " x ");
  let previous = "";

  while (previous !== text) {
    previous = text;

    text = text.replaceAll(CLOSED_GROUP_PATTERN, " x ");
  }

  const openGroup = text.lastIndexOf("(");

  return openGroup === -1 ? text : text.slice(openGroup + 1);
};

/** Classifies the cursor position from the statement text before it. */
const completionClause: (statementBefore: string) => CompletionClause = (
  statementBefore
) => {
  const text = normalizeBeforeCursor(statementBefore);
  const withoutPartial = text.replace(PARTIAL_WORD_PATTERN, "");
  let last: string | undefined;

  for (const [, keyword] of withoutPartial.matchAll(CLAUSE_KEYWORD_PATTERN)) {
    last = keyword;
  }

  if (last === undefined) {
    return withoutPartial.trim() === "" ? "statement" : "other";
  }

  const clause = last.toLowerCase().replaceAll(/\s+/gu, " ");

  if (clause === "as") {
    return withoutPartial.trimEnd().toLowerCase().endsWith("as")
      ? "alias"
      : "expression";
  }

  if (EXPRESSION_CLAUSES.has(clause)) {
    return "expression";
  }

  if (RELATION_CLAUSES.has(clause)) {
    return "relation";
  }

  return "other";
};

const IN_SCOPE_COLUMN_BOOST = 10;
const SCHEMA_COLUMN_BOOST = 6;
const FUNCTION_BOOST = 4;
const KEYWORD_BOOST = -2;

const STATEMENT_KEYWORDS = [
  "SELECT",
  "WITH",
  "EXPLAIN",
  "EXPLAIN ANALYZE",
  "SHOW",
  "VALUES",
  "TABLE",
];

const CLAUSE_KEYWORDS = [
  "FROM",
  "WHERE",
  "JOIN",
  "LEFT JOIN",
  "INNER JOIN",
  "RIGHT JOIN",
  "FULL JOIN",
  "CROSS JOIN",
  "ON",
  "USING",
  "GROUP BY",
  "HAVING",
  "ORDER BY",
  "LIMIT",
  "OFFSET",
  "UNION",
  "UNION ALL",
  "INTERSECT",
  "EXCEPT",
  "AS",
];

const EXPRESSION_KEYWORDS = [
  "DISTINCT",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "AND",
  "OR",
  "NOT",
  "NULL",
  "TRUE",
  "FALSE",
  "IN",
  "IS",
  "LIKE",
  "ILIKE",
  "BETWEEN",
  "EXISTS",
  "ANY",
  "ALL",
  "CAST",
  "INTERVAL",
  "CURRENT_DATE",
  "CURRENT_TIMESTAMP",
  "OVER",
  "PARTITION BY",
  "FILTER",
  "ASC",
  "DESC",
  "NULLS FIRST",
  "NULLS LAST",
];

const COMMON_FUNCTIONS = [
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "coalesce",
  "nullif",
  "greatest",
  "least",
  "now",
  "date_trunc",
  "extract",
  "age",
  "to_char",
  "to_date",
  "lower",
  "upper",
  "length",
  "trim",
  "substring",
  "replace",
  "concat",
  "split_part",
  "string_agg",
  "array_agg",
  "json_agg",
  "jsonb_agg",
  "jsonb_build_object",
  "row_number",
  "rank",
  "dense_rank",
  "lag",
  "lead",
  "round",
  "abs",
  "generate_series",
  "pg_size_pretty",
];

const keywordCompletions = (keywords: readonly string[]) =>
  keywords.map<Completion>((label) => ({
    boost: KEYWORD_BOOST,
    label,
    type: "keyword",
  }));

const STATEMENT_OPTIONS = keywordCompletions(STATEMENT_KEYWORDS);
const RELATION_OPTIONS = keywordCompletions(CLAUSE_KEYWORDS);

const EXPRESSION_KEYWORD_OPTIONS = keywordCompletions([
  ...EXPRESSION_KEYWORDS,
  ...CLAUSE_KEYWORDS,
]);

const FUNCTION_OPTIONS: Completion[] = COMMON_FUNCTIONS.map((name) =>
  snippetCompletion(`${name}(\${})`, {
    boost: FUNCTION_BOOST,
    label: name,
    type: "function",
  })
);

interface ScopedColumns {
  /** No FROM yet: columns of the default schema's tables, as a guess. */
  fromSchema: readonly {
    column: CompletionColumn;
    relation: string;
  }[];
  /** Columns of relations the statement references, with their relation. */
  inScope: readonly {
    column: CompletionColumn;
    relation: string;
  }[];
}

const columnOptions = (entries: ScopedColumns["inScope"], boost: number) =>
  entries.map<Completion>(({ column, relation }) => ({
    boost,
    detail: `${column.type} · ${relation}`,
    label: column.name,
    type: column.isPrimaryKey ? "primary-key" : "column",
  }));

/** The options our source contributes for a clause (lang-sql adds tables). */
const contextOptions = (clause: CompletionClause, columns: ScopedColumns) => {
  if (clause === "statement") {
    return STATEMENT_OPTIONS;
  }

  if (clause === "relation" || clause === "other") {
    return RELATION_OPTIONS;
  }

  if (clause === "expression") {
    return [
      ...columnOptions(columns.inScope, IN_SCOPE_COLUMN_BOOST),
      ...(columns.inScope.length === 0
        ? columnOptions(columns.fromSchema, SCHEMA_COLUMN_BOOST)
        : []),
      ...FUNCTION_OPTIONS,
      ...EXPRESSION_KEYWORD_OPTIONS,
    ];
  }

  return [];
};

/**
 * Resolves the columns a statement can use: those of the relations it
 * references (FROM/JOIN) when their columns are loaded, otherwise the default
 * schema's tables so a bare `SELECT st` still finds `status`.
 */
const scopedColumns = ({
  columnsByRelation,
  defaultSchema,
  referenced,
  relations,
}: {
  columnsByRelation: ReadonlyMap<string, readonly CompletionColumn[]>;
  defaultSchema: string;
  referenced: readonly ReferencedRelation[];
  relations: readonly SqlRelation[];
}) => {
  const label = (schema: string, name: string) =>
    schema === defaultSchema ? name : `${schema}.${name}`;

  const inScope = referenced.flatMap((relation) =>
    (columnsByRelation.get(relationKey(relation)) ?? []).map((column) => ({
      column,
      relation: label(relation.schema, relation.name),
    }))
  );

  const fromSchema =
    referenced.length > 0
      ? []
      : relations.flatMap((relation) =>
          relation.schema === defaultSchema
            ? (columnsByRelation.get(relationKey(relation)) ?? []).map(
                (column) => ({ column, relation: relation.name })
              )
            : []
        );

  return { fromSchema, inScope } satisfies ScopedColumns;
};

/**
 * The statement the cursor is in: the text before the cursor (to classify
 * the clause) and the whole statement (FROM may come after the cursor, as in
 * `SELECT st| FROM orders`). Between a `;` and the next statement the cursor
 * starts a new, empty statement.
 */
const statementAround = (doc: string, pos: number) => {
  const statements = splitSqlStatements(doc);

  const containing = statements.find(
    (statement) => pos >= statement.from && pos <= statement.to
  );

  if (containing) {
    return {
      before: doc.slice(containing.from, pos),
      full: containing.text,
    } satisfies { before: string; full: string };
  }

  const previous = statements.findLast((statement) => statement.to < pos);
  const start = previous ? previous.from : 0;
  const terminator = previous ? doc.indexOf(";", previous.to) : -1;

  if (terminator !== -1 && terminator < pos) {
    return { before: doc.slice(terminator + 1, pos), full: "" } satisfies {
      before: string;
      full: string;
    };
  }

  return {
    before: doc.slice(start, pos),
    full: doc.slice(start, pos),
  } satisfies { before: string; full: string };
};

export type { CompletionClause, ScopedColumns };

export { completionClause, contextOptions, scopedColumns, statementAround };
