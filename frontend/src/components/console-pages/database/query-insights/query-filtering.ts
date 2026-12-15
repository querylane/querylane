"use client";

import type { QueryKindFilter } from "@/components/console-pages/database/query-insights/query-classification";
import { queryMatchesKind } from "@/components/console-pages/database/query-insights/query-classification";
import { queryInsightLabel } from "@/lib/query/insights";
import type { QueryRuntimeInsight } from "@/protogen/querylane/console/v1alpha1/database_pb";

interface IndexedQueryRuntimeInsight {
  index: number;
  query: QueryRuntimeInsight;
  selectionKey: string;
}

const indexQueries = (queries: QueryRuntimeInsight[]) => {
  const queryIdCounts = new Map<bigint, number>();

  for (const query of queries) {
    queryIdCounts.set(
      query.queryId,
      (queryIdCounts.get(query.queryId) ?? 0) + 1
    );
  }

  return queries.map((query, index) => {
    const selectionKey =
      query.queryId !== 0n && queryIdCounts.get(query.queryId) === 1
        ? `queryid:${query.queryId.toString()}`
        : [
            "snapshot",
            index.toString(),
            query.queryId.toString(),
            query.query,
            query.calls.toString(),
            query.totalTimeMs.toString(),
          ].join(":");

    return { index, query, selectionKey };
  });
};

const filterQueries = ({
  kind,
  meanThreshold,
  queries,
  search,
}: {
  kind: QueryKindFilter;
  meanThreshold: number;
  queries: QueryRuntimeInsight[];
  search: string;
}) => {
  const normalizedSearch = search.trim().toLowerCase();

  return indexQueries(queries).filter(({ query }) => {
    if (!queryMatchesKind(query, kind)) {
      return false;
    }

    if (meanThreshold > 0 && query.meanTimeMs <= meanThreshold) {
      return false;
    }

    if (normalizedSearch.length === 0) {
      return true;
    }

    return queryInsightLabel(query).toLowerCase().includes(normalizedSearch);
  });
};

export type { IndexedQueryRuntimeInsight };

export { filterQueries, indexQueries };
