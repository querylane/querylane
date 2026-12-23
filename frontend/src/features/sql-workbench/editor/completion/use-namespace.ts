import type { SQLNamespace } from "@codemirror/lang-sql";
import { useTransport } from "@connectrpc/connect-query";
import { useQueries } from "@tanstack/react-query";
import { useDeferredValue } from "react";
import { relationColumnsQueryOptions } from "@/features/sql-workbench/catalog/columns-query";
import type { SqlRelation } from "@/features/sql-workbench/catalog/relation";
import {
  DEFAULT_SCHEMA,
  relationKey,
  toSqlRelation,
} from "@/features/sql-workbench/catalog/relation";
import type { CompletionColumn } from "@/features/sql-workbench/editor/completion/namespace";
import {
  buildCompletionNamespace,
  extractReferencedRelations,
} from "@/features/sql-workbench/editor/completion/namespace";
import { splitSqlStatements } from "@/features/sql-workbench/editor/statements";
import { useDatabaseCatalogQuery } from "@/hooks/api/database/catalog/overview";

const NO_RELATIONS: SqlRelation[] = [];
const SCHEMA_COLUMN_TABLE_LIMIT = 12;
const SELECT_START_PATTERN = /^\s*select\b/iu;
const FROM_PATTERN = /\bfrom\b/iu;

/** What the editor's contextual completion needs besides the namespace. */
interface CompletionScope {
  columnsByRelation: ReadonlyMap<string, readonly CompletionColumn[]>;
  defaultSchema: string;
  relations: readonly SqlRelation[];
}

const hasSelectWithoutFrom = (text: string) =>
  splitSqlStatements(text).some(
    (statement) =>
      SELECT_START_PATTERN.test(statement.text) &&
      !FROM_PATTERN.test(statement.text)
  );

/**
 * Produces the autocompletion namespace for the editor (all relations from
 * the catalog, plus columns for the relations the current text references)
 * and the scope the contextual source ranks columns from.
 */
const useSqlCompletionNamespace = ({
  canReadCatalog,
  databaseId,
  defaultSchema,
  instanceId,
  text,
}: {
  canReadCatalog: boolean;
  databaseId: string;
  /** The tab's chosen schema; unqualified names resolve there first. */
  defaultSchema?: string | undefined;
  instanceId: string;
  text: string;
}) => {
  const transport = useTransport();

  const catalog = useDatabaseCatalogQuery({
    databaseId,
    enabled: canReadCatalog,
    instanceId,
  });

  const objects = catalog.isEnabled ? catalog.data?.objects : undefined;

  const relations =
    objects?.map((object) => toSqlRelation(object)) ?? NO_RELATIONS;

  const kindByKey = new Map(
    relations.flatMap((relation) =>
      relation.kind === "table" || relation.isMaterialized
        ? [[relationKey(relation), relation.kind] as const]
        : []
    )
  );

  const deferredText = useDeferredValue(text);

  const referenced = extractReferencedRelations(
    deferredText,
    relations,
    defaultSchema
  ).filter((relation) => kindByKey.has(relationKey(relation)));

  const schema = defaultSchema ?? DEFAULT_SCHEMA;

  const schemaTables = hasSelectWithoutFrom(deferredText)
    ? relations
        .filter(
          (relation) =>
            relation.schema === schema && kindByKey.has(relationKey(relation))
        )
        .slice(0, SCHEMA_COLUMN_TABLE_LIMIT)
    : [];

  const wanted = [
    ...new Map(
      [...referenced, ...schemaTables].map((relation) => [
        relationKey(relation),
        relation,
      ])
    ).values(),
  ];

  const columnQueries = useQueries({
    queries: wanted.map((relation) =>
      relationColumnsQueryOptions(transport, {
        databaseId,
        instanceId,
        kind: kindByKey.get(relationKey(relation)) ?? "table",
        name: relation.name,
        schema: relation.schema,
      })
    ),
  });

  const columns = new Map<string, readonly CompletionColumn[]>();

  for (const [index, relation] of wanted.entries()) {
    const data = columnQueries[index]?.data;

    if (data) {
      columns.set(relationKey(relation), data);
    }
  }

  return {
    namespace: buildCompletionNamespace({ columns, relations }),
    scope: { columnsByRelation: columns, defaultSchema: schema, relations },
  } satisfies { namespace: SQLNamespace; scope: CompletionScope };
};

export type { CompletionScope };

export { useSqlCompletionNamespace };
