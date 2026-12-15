"use client";

import type { IndexedQueryRuntimeInsight } from "@/components/console-pages/database/query-insights/query-filtering";
import { indexQueries } from "@/components/console-pages/database/query-insights/query-filtering";
import type { QueryRuntimeInsight } from "@/protogen/querylane/console/v1alpha1/database_pb";

interface QuerySelection {
  selectionKey: string;
  snapshotSource: QueryRuntimeInsight[] | null;
}

const createQuerySelection = (
  entry: IndexedQueryRuntimeInsight,
  queries: QueryRuntimeInsight[]
) =>
  ({
    selectionKey: entry.selectionKey,
    snapshotSource: entry.selectionKey.startsWith("snapshot:") ? queries : null,
  }) satisfies QuerySelection;

const findSelectedQuery = ({
  queries,
  selection,
}: {
  queries: QueryRuntimeInsight[];
  selection: QuerySelection | null;
}) => {
  if (
    !selection ||
    (selection.snapshotSource && selection.snapshotSource !== queries)
  ) {
    return null;
  }

  return (
    indexQueries(queries).find(
      (query) => query.selectionKey === selection.selectionKey
    )?.query ?? null
  );
};

export type { QuerySelection };

export { createQuerySelection, findSelectedQuery };
