"use client";

import { cn } from "cn";
import { TOP_QUERY_COLUMNS } from "@/components/console-pages/database/query-insights/query-columns";
import type { IndexedQueryRuntimeInsight } from "@/components/console-pages/database/query-insights/query-filtering";
import { ListCells } from "@/components/list-view/list-cells";
import { ListSortHeader } from "@/components/list-view/list-sort-header";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Progress } from "@/components/ui/querylane/feedback/progress";
import { SqlCodeBlock } from "@/components/ui/querylane/syntax/sql-code-block";
import {
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/querylane/tables/cells";
import {
  Table,
  TableBody,
  TableHeader,
} from "@/components/ui/querylane/tables/table";
import type { useListColumnSelection } from "@/lib/lists/columns";
import type { ListSort } from "@/lib/lists/layout";
import { listSortDirection } from "@/lib/lists/layout";
import {
  formatInsightInteger,
  formatInsightMs,
  insightProgressValue,
  queryInsightLabel,
} from "@/lib/query/insights";

const TopQueriesTable = ({
  columnSelection,
  onSelectQuery,
  queries,
  sortState,
  selectedQueryKey,
}: {
  columnSelection: ReturnType<typeof useListColumnSelection>;
  onSelectQuery: (query: IndexedQueryRuntimeInsight) => void;
  queries: IndexedQueryRuntimeInsight[];
  sortState: { sorting: ListSort[]; setSorting: (next: ListSort[]) => void };
  selectedQueryKey: string | null;
}) => {
  if (queries.length === 0) {
    return (
      <div className="px-5 py-8 text-sm text-muted-foreground">
        No matching query runtime data.
      </div>
    );
  }

  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow presentation="static">
            {columnSelection.visibleIds.map((id) => (
              <TableHead
                aria-label={
                  TOP_QUERY_COLUMNS.find((column) => column.id === id)?.label
                }
                aria-sort={listSortDirection(id, sortState.sorting)}
                className={cn(
                  id === "relative" && "w-28",
                  (id === "calls" || id === "mean" || id === "total") &&
                    "text-right"
                )}
                key={id}
                presentation={id === "query" ? "insight-leading" : "insight"}
              >
                <ListSortHeader
                  id={id}
                  label={
                    TOP_QUERY_COLUMNS.find((column) => column.id === id)
                      ?.label ?? id
                  }
                  {...sortState}
                />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {queries.map((entry) => {
            const { query } = entry;
            const queryLabel = queryInsightLabel(query);
            const rowSelectionKey = entry.selectionKey;
            const selected = selectedQueryKey === rowSelectionKey;

            const handleSelectQuery = () => {
              onSelectQuery(entry);
            };

            return (
              <TableRow
                key={entry.selectionKey}
                presentation={selected ? "selected" : undefined}
              >
                <ListCells
                  cells={{
                    query: (
                      <TableCell
                        className="max-w-[34rem] min-w-0"
                        presentation="insight-leading"
                      >
                        <Button
                          aria-label={queryLabel}
                          aria-pressed={selected}
                          className="h-auto w-full justify-start overflow-hidden text-left"
                          onClick={handleSelectQuery}
                          presentation="query"
                          type="button"
                          variant="ghost"
                        >
                          <SqlCodeBlock
                            copyable={false}
                            sql={queryLabel}
                            variant="inline"
                          />
                        </Button>
                      </TableCell>
                    ),
                    calls: (
                      <TableCell
                        className="text-right"
                        presentation="numeric-muted"
                      >
                        {formatInsightInteger(query.calls)}
                      </TableCell>
                    ),
                    mean: (
                      <TableCell
                        className="text-right"
                        presentation="numeric-muted"
                      >
                        {formatInsightMs(query.meanTimeMs)}
                      </TableCell>
                    ),
                    total: (
                      <TableCell className="text-right" presentation="numeric">
                        {formatInsightMs(query.totalTimeMs)}
                      </TableCell>
                    ),
                    relative: (
                      <TableCell>
                        <Progress
                          aria-label={`Runtime relative to top query for ${queryLabel}`}
                          density="compact"
                          value={insightProgressValue(query.totalTimeRatio)}
                        />
                      </TableCell>
                    ),
                  }}
                  order={columnSelection.visibleIds}
                />
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};

export { TopQueriesTable };
