"use client";

import { isNonEmptyString } from "@/lib/value-guards";
import type { QueryRuntimeInsight } from "@/protogen/querylane/console/v1alpha1/database_pb";

type QueryKindFilter = "all" | "reads" | "writes";

const QUERY_KIND_FILTER_OPTIONS = [
  { label: "Read queries", value: "reads" },
  { label: "Write queries", value: "writes" },
] satisfies {
  label: string;
  value: Exclude<QueryKindFilter, "all">;
}[];

const LEADING_EXPLAIN_RE = /^EXPLAIN\b\s*(?:\([^)]*\)\s*)?/iu;

const LEADING_EXPLAIN_FLAG_RE = /^(?:(?:ANALYZE|VERBOSE)\b\s*)+/iu;

const WITH_QUERY_RE = /^WITH\b/iu;

const READ_QUERY_RE = /^(?:SELECT|SHOW|TABLE|VALUES)\b/iu;

const WRITE_QUERY_RE =
  /^(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE|CALL|DO)\b/iu;

const WRITE_QUERY_KEYWORD_RE =
  /\b(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|GRANT|REVOKE|CALL|DO)\b/iu;

const LEADING_SQL_COMMENT_RE =
  /^(?:(?:\/\*[\s\S]*?\*\/)|(?:--[^\r\n]*(?:\r?\n|$)))\s*/u;

const COPY_KEYWORD_RE = /^COPY\b/iu;

const DOLLAR_QUOTE_DELIMITER_RE = /^\$[A-Za-z_0-9]*\$/u;

const SQL_WORD_START_RE = /[A-Za-z_]/u;

const SQL_WORD_RE = /^[A-Za-z_][A-Za-z_0-9$]*/u;

const queryKindFromSelectedValues = (values: string[]) => {
  const value = values.at(-1);

  return value === "reads" || value === "writes" ? value : "all";
};

const stripLeadingExplain = (queryText: string) =>
  queryText
    .replace(LEADING_EXPLAIN_RE, "")
    .trimStart()
    .replace(LEADING_EXPLAIN_FLAG_RE, "")
    .trimStart();

const stripLeadingSqlComments = (queryText: string) => {
  let statement = queryText.trimStart();
  let previousStatement: string;

  do {
    previousStatement = statement;

    statement = statement.replace(LEADING_SQL_COMMENT_RE, "").trimStart();
  } while (statement !== previousStatement);

  return statement;
};

const skipQuotedSql = (statement: string, index: number, quote: string) => {
  let nextIndex = index + 1;

  while (nextIndex < statement.length) {
    if (statement[nextIndex] !== quote) {
      nextIndex += 1;

      continue;
    }

    if (statement[nextIndex + 1] === quote) {
      nextIndex += 2;

      continue;
    }

    return nextIndex + 1;
  }

  return statement.length;
};

const skipSqlComment = (statement: string, index: number) => {
  const character = statement[index];
  const nextCharacter = statement[index + 1];

  if (character === "-" && nextCharacter === "-") {
    const newlineIndex = statement.indexOf("\n", index + 2);

    return newlineIndex === -1 ? statement.length : newlineIndex + 1;
  }

  if (character === "/" && nextCharacter === "*") {
    const commentEndIndex = statement.indexOf("*/", index + 2);

    return commentEndIndex === -1 ? statement.length : commentEndIndex + 2;
  }

  return null;
};

const skipProtectedSql = (statement: string, index: number) => {
  const character = statement[index];

  if (character === "'" || character === '"') {
    return skipQuotedSql(statement, index, character);
  }

  if (character === "$") {
    const delimiter = DOLLAR_QUOTE_DELIMITER_RE.exec(
      statement.slice(index)
    )?.[0];

    if (isNonEmptyString(delimiter)) {
      const closingIndex = statement.indexOf(
        delimiter,
        index + delimiter.length
      );

      return closingIndex === -1
        ? statement.length
        : closingIndex + delimiter.length;
    }
  }

  return skipSqlComment(statement, index);
};

const updateParenthesesDepth = (
  character: string | undefined,
  depth: number
) => {
  if (character === "(") {
    return depth + 1;
  }

  if (character === ")") {
    return Math.max(0, depth - 1);
  }

  return depth;
};

interface CopyScanState {
  direction: "from" | "to" | null;
  index: number;
  parenthesesDepth: number;
}

const scanCopySegment = (
  statement: string,
  index: number,
  parenthesesDepth: number
) => {
  const protectedSqlEnd = skipProtectedSql(statement, index);

  if (protectedSqlEnd !== null) {
    return {
      direction: null,
      index: protectedSqlEnd,
      parenthesesDepth,
    } satisfies CopyScanState;
  }

  const character = statement[index];

  if (character === undefined) {
    return {
      direction: null,
      index: statement.length,
      parenthesesDepth,
    } satisfies CopyScanState;
  }

  const nextDepth = updateParenthesesDepth(character, parenthesesDepth);

  const wordMatch =
    nextDepth === 0 && SQL_WORD_START_RE.test(character)
      ? SQL_WORD_RE.exec(statement.slice(index))
      : null;

  if (!wordMatch) {
    return {
      direction: null,
      index: index + 1,
      parenthesesDepth: nextDepth,
    } satisfies CopyScanState;
  }

  const word = wordMatch[0].toLowerCase();
  const previousNonSpace = statement.slice(0, index).trimEnd().at(-1);

  const direction =
    previousNonSpace !== "." && (word === "from" || word === "to")
      ? word
      : null;

  return {
    direction,
    index: index + wordMatch[0].length,
    parenthesesDepth: nextDepth,
  } satisfies CopyScanState;
};

const copyDirection = (statement: string) => {
  const copyKeyword = COPY_KEYWORD_RE.exec(statement);

  if (!copyKeyword) {
    return null;
  }

  let parenthesesDepth = 0;
  let index = copyKeyword[0].length;

  while (index < statement.length) {
    const state = scanCopySegment(statement, index, parenthesesDepth);

    if (state.direction) {
      return state.direction;
    }

    ({ index, parenthesesDepth } = state);
  }

  return null;
};

const classifyQuery = (query: QueryRuntimeInsight) => {
  const queryText = query.query.trim();

  if (!queryText) {
    return "other";
  }

  const statement = stripLeadingSqlComments(
    stripLeadingExplain(stripLeadingSqlComments(queryText))
  );

  const direction = copyDirection(statement);

  if (direction) {
    return direction === "to" ? "read" : "write";
  }

  if (WITH_QUERY_RE.test(statement)) {
    return WRITE_QUERY_KEYWORD_RE.test(statement) ? "write" : "read";
  }

  if (WRITE_QUERY_RE.test(statement)) {
    return "write";
  }

  if (READ_QUERY_RE.test(statement)) {
    return "read";
  }

  return "other";
};

const queryMatchesKind = (
  query: QueryRuntimeInsight,
  filter: QueryKindFilter
) => {
  switch (filter) {
    case "all": {
      return true;
    }
    case "reads": {
      return classifyQuery(query) === "read";
    }
    case "writes": {
      return classifyQuery(query) === "write";
    }
    default: {
      return filter satisfies never;
    }
  }
};

export type { QueryKindFilter };

export {
  QUERY_KIND_FILTER_OPTIONS,
  queryKindFromSelectedValues,
  queryMatchesKind,
};
