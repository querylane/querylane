"use client";

import { X } from "lucide-react";
import type { RefObject } from "react";
import { CardShell } from "@/components/console-pages/database/query-insights/insight-card";
import { Button } from "@/components/querylane-ui/buttons/button";
import { CardContent } from "@/components/querylane-ui/content/card/card";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/content/card/heading";
import { SqlCodeBlock } from "@/components/querylane-ui/syntax/sql-code-block";
import {
  formatInsightInteger,
  formatInsightMs,
  formatInsightPercent,
  queryInsightLabel,
} from "@/lib/query/insights";
import { cn } from "@/lib/utils";
import type { QueryRuntimeInsight } from "@/protogen/querylane/console/v1alpha1/database_pb";

function QueryStatsGrid({ query }: { query: QueryRuntimeInsight }) {
  const stats = [
    { label: "Calls", value: formatInsightInteger(query.calls) },
    { label: "Mean", value: formatInsightMs(query.meanTimeMs) },
    { label: "Total", value: formatInsightMs(query.totalTimeMs) },
    {
      label: "Relative to top",
      value: formatInsightPercent(query.totalTimeRatio),
    },
  ];

  return (
    <div className="grid min-w-0 grid-cols-2 gap-2">
      {stats.map((stat) => (
        <div
          className="min-w-0 rounded-lg border border-border p-3"
          key={stat.label}
        >
          <div className="text-xs font-medium text-muted-foreground">
            {stat.label}
          </div>
          <div className="mt-1 font-mono text-sm tabular-nums">
            {stat.value}
          </div>
        </div>
      ))}
    </div>
  );
}

function QueryDetailPanel({
  className,
  onClose,
  panelRef,
  query,
}: {
  className?: string;
  onClose: () => void;
  panelRef: RefObject<HTMLElement | null>;
  query: QueryRuntimeInsight | null;
}) {
  if (!query) {
    return null;
  }

  return (
    <section
      aria-label="Query detail"
      className={cn("min-w-0 lg:sticky lg:top-0", className)}
      ref={panelRef}
      tabIndex={-1}
    >
      <CardShell className="min-w-0">
        <CardHeader presentation="insights">
          <div className="flex items-start gap-3">
            <div className="min-w-0">
              <CardTitle>Query detail</CardTitle>
              <CardDescription presentation="identifier">
                queryid {query.queryId.toString()}
              </CardDescription>
            </div>
            <Button
              aria-label="Close query detail"
              className="ml-auto"
              onClick={onClose}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <X className="size-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid min-w-0" presentation="insights">
          <SqlCodeBlock
            className="max-h-56"
            sql={queryInsightLabel(query)}
            wrap={true}
          />
          <QueryStatsGrid query={query} />
        </CardContent>
      </CardShell>
    </section>
  );
}

export { QueryDetailPanel };
