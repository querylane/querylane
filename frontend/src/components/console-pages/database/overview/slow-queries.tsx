import { Gauge } from "lucide-react";
import type { ReactNode } from "react";
import {
  formatMs,
  ratioToPercent,
} from "@/components/console-pages/database/overview/database-overview-model";
import { CardLoadingRows } from "@/components/console-pages/database/overview/overview-measures";
import { InlineMeter } from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
} from "@/components/console-pages/layout/overview-kit";
import { Button } from "@/components/querylane-ui/buttons/button";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";
import { formatRows } from "@/features/data-explorer/format-rows";
import { cn } from "@/lib/utils";
import type { DatabaseQueryInsights } from "@/protogen/querylane/console/v1alpha1/database_pb";

const FULL_SHARE = 100;

const PG_STAT_STATEMENTS_DDL = "CREATE EXTENSION pg_stat_statements;";

function SlowQueriesSetupRow() {
  return (
    <OverviewCardBody className="flex flex-col gap-3 @[36rem]:flex-row @[36rem]:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Gauge aria-hidden="true" className="size-4 text-muted-foreground" />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="text-sm font-medium text-foreground">
            Query statistics are off
          </p>
          <p className="text-(length:--text-caption) text-muted-foreground">
            Install pg_stat_statements to rank queries.
          </p>
        </div>
      </div>
      <span className="inline-flex max-w-full shrink-0 items-center gap-1 self-start rounded-lg bg-muted py-0.5 pr-0.5 pl-2.5 @[36rem]:self-center">
        <code className="truncate font-mono text-xs text-foreground">
          {PG_STAT_STATEMENTS_DDL}
        </code>
        <CopyIconButton
          ariaLabel="Copy CREATE EXTENSION statement"
          size="icon-xs"
          value={PG_STAT_STATEMENTS_DDL}
        />
      </span>
    </OverviewCardBody>
  );
}

function SlowQueryRow({
  onOpen,
  query,
}: {
  onOpen: () => void;
  query: DatabaseQueryInsights["topQueries"][number];
}) {
  return (
    <Button
      onClick={onOpen}
      presentation="overview-row"
      type="button"
      variant="ghost"
    >
      <span className="flex min-w-0 items-baseline gap-3">
        <code className="min-w-0 flex-1 truncate font-mono text-(length:--text-caption) text-foreground">
          {query.query || "(query text unavailable)"}
        </code>
        <span className="shrink-0 font-medium text-(length:--text-caption) text-foreground tabular-nums">
          {formatMs(query.meanTimeMs)}
          <span className="font-normal text-muted-foreground"> mean</span>
        </span>
      </span>
      <span className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
        <span>{formatRows(Number(query.calls))} calls</span>
        <span>{formatMs(query.totalTimeMs)} total</span>
        <InlineMeter
          className="ml-auto w-24"
          max={FULL_SHARE}
          value={ratioToPercent(query.totalTimeRatio)}
        />
      </span>
    </Button>
  );
}

function SlowQueriesCard({
  className,
  insights,
  isPending,
  onOpenInsights,
}: {
  className?: string;
  insights: DatabaseQueryInsights | undefined;
  isPending: boolean;
  onOpenInsights: () => void;
}) {
  const available = insights?.queryStatsAvailable === true;
  let body: ReactNode;

  if (isPending) {
    body = (
      <OverviewCardBody>
        <CardLoadingRows label="Loading query statistics" />
      </OverviewCardBody>
    );
  } else if (insights && available) {
    body = (
      <OverviewCardBody className="flex flex-col">
        {insights.topQueries.map((query) => (
          <SlowQueryRow
            key={`${query.queryId}-${query.query}`}
            onOpen={onOpenInsights}
            query={query}
          />
        ))}
      </OverviewCardBody>
    );
  } else {
    body = <SlowQueriesSetupRow />;
  }

  return (
    <OverviewCard className={cn("@container", className)}>
      <OverviewCardHeader
        icon={Gauge}
        meta={available ? "by total execution time" : undefined}
        title="Slowest queries"
      />
      {body}
    </OverviewCard>
  );
}

export { SlowQueriesCard };
