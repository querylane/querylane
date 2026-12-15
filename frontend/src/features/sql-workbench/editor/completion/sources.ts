"use client";

import type {
  CompletionContext,
  CompletionSource,
} from "@codemirror/autocomplete";
import type { SQLNamespace } from "@codemirror/lang-sql";
import { PostgreSQL, schemaCompletionSource } from "@codemirror/lang-sql";
import { DEFAULT_SCHEMA } from "@/features/sql-workbench/catalog/relation";
import type { CompletionClause } from "@/features/sql-workbench/editor/completion/context";
import {
  completionClause,
  contextOptions,
  scopedColumns,
  statementAround,
} from "@/features/sql-workbench/editor/completion/context";
import {
  extractReferencedRelations,
  isRelationPosition,
} from "@/features/sql-workbench/editor/completion/namespace";
import type { CompletionScope } from "@/features/sql-workbench/editor/completion/use-namespace";

interface CompletionCatalog {
  defaultSchema: string;
  namespace: SQLNamespace;
  scope: CompletionScope;
}

const RELATION_LOOKBEHIND_CHARS = 200;

const WORD_BEFORE_PATTERN = /[\w$]*/u;

const WORD_PATTERN = /^[\w$]*$/u;

const EMPTY_SCOPE: CompletionScope = {
  columnsByRelation: new Map(),
  defaultSchema: DEFAULT_SCHEMA,
  relations: [],
};

const clauseAt = (context: CompletionContext) => {
  const { before, full } = statementAround(
    context.state.doc.toString(),
    context.pos
  );

  return { before, clause: completionClause(before), full };
};

const leavesToCatalog = (clause: CompletionClause, before: string) => {
  if (clause === "alias") {
    return true;
  }

  return (
    clause === "relation" &&
    isRelationPosition(before.slice(-RELATION_LOOKBEHIND_CHARS))
  );
};

const contextualSource = (catalogRef: {
  readonly current: CompletionCatalog;
}) =>
  ((context) => {
    const word = context.matchBefore(WORD_BEFORE_PATTERN);
    const idle = !word || (word.from === word.to && !context.explicit);

    if (idle || context.state.sliceDoc(word.from - 1, word.from) === ".") {
      return null;
    }

    const { before, clause, full } = clauseAt(context);

    if (leavesToCatalog(clause, before)) {
      return null;
    }

    const { scope } = catalogRef.current;

    const columns = scopedColumns({
      ...scope,
      referenced: extractReferencedRelations(
        full,
        scope.relations,
        scope.defaultSchema
      ),
    });

    return {
      from: word.from,
      options: contextOptions(clause, columns),
      validFor: WORD_PATTERN,
    };
  }) satisfies CompletionSource;

const catalogSource = (catalogRef: { readonly current: CompletionCatalog }) => {
  let built:
    | {
        defaultSchema: string;
        namespace: SQLNamespace;
        source: CompletionSource;
      }
    | undefined;

  return (async (context) => {
    const { clause } = clauseAt(context);

    if (clause === "statement" || clause === "alias") {
      return null;
    }

    const { defaultSchema, namespace } = catalogRef.current;

    if (
      built?.namespace !== namespace ||
      built.defaultSchema !== defaultSchema
    ) {
      built = {
        defaultSchema,
        namespace,
        source: schemaCompletionSource({
          defaultSchema,
          dialect: PostgreSQL,
          schema: namespace,
        }),
      };
    }

    return await built.source(context);
  }) satisfies CompletionSource;
};

export type { CompletionCatalog };

export { catalogSource, contextualSource, EMPTY_SCOPE };
