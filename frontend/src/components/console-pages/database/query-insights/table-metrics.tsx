"use client";

import { CardShell } from "@/components/console-pages/database/query-insights/insight-card";
import { CardContent } from "@/components/querylane-ui/content/card/card";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/querylane-ui/content/card/heading";
import { Progress } from "@/components/querylane-ui/feedback/progress";
import { WarningBadge } from "@/components/querylane-ui/feedback/warning-badge";
import {
  formatInsightInteger,
  formatInsightPercent,
  formatQualifiedTable,
  insightProgressValue,
} from "@/lib/query/insights";
import { formatBytes } from "@/lib/resources/format";
import type {
  SequentialScanHotspot,
  TableCacheHitInsight,
} from "@/protogen/querylane/console/v1alpha1/database_pb";

const CACHE_HIT_WARNING_THRESHOLD = 0.9;

function SequentialScanHotspotsCard({
  hotspots,
}: {
  hotspots: SequentialScanHotspot[];
}) {
  return (
    <CardShell>
      <CardHeader presentation="compact">
        <CardTitle>Sequential scan hotspots</CardTitle>
        <CardDescription>
          Large tables read without matching index usage.
        </CardDescription>
      </CardHeader>
      <CardContent presentation="chart">
        {hotspots.length > 0 ? (
          <div className="divide-y divide-border">
            {hotspots.map((hotspot) => (
              <div
                className="grid gap-2 px-5 py-3"
                key={`${hotspot.schemaName}.${hotspot.tableName}`}
              >
                <div className="flex items-center gap-3">
                  <span className="min-w-0 truncate font-mono text-xs">
                    {formatQualifiedTable(
                      hotspot.schemaName,
                      hotspot.tableName
                    )}
                  </span>
                  <span className="ml-auto font-mono text-xs tabular-nums">
                    {formatInsightPercent(hotspot.sequentialScanRatio)}
                  </span>
                </div>
                <Progress
                  aria-label={`Sequential scan ratio for ${formatQualifiedTable(hotspot.schemaName, hotspot.tableName)}`}
                  density="compact"
                  value={insightProgressValue(hotspot.sequentialScanRatio)}
                  variant="warning"
                />
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{formatBytes(hotspot.totalSizeBytes)}</span>
                  <span>
                    {formatInsightInteger(hotspot.sequentialScans)} sequential
                    scans
                  </span>
                  <span>
                    {formatInsightInteger(hotspot.indexScans)} index scans
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            No sequential scan pressure reported yet.
          </p>
        )}
      </CardContent>
    </CardShell>
  );
}

function TableCacheHitCard({
  cacheHits,
}: {
  cacheHits: TableCacheHitInsight[];
}) {
  return (
    <CardShell>
      <CardHeader presentation="compact">
        <CardTitle>Cache hit by table</CardTitle>
        <CardDescription>
          Heap blocks served from shared buffers.
        </CardDescription>
      </CardHeader>
      <CardContent presentation="chart">
        {cacheHits.length > 0 ? (
          <div className="divide-y divide-border">
            {cacheHits.map((cacheHit) => {
              const warning = cacheHit.hitRatio < CACHE_HIT_WARNING_THRESHOLD;

              const label = formatQualifiedTable(
                cacheHit.schemaName,
                cacheHit.tableName
              );

              return (
                <div className="grid gap-2 px-5 py-3" key={label}>
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 truncate font-mono text-xs">
                      {label}
                    </span>
                    {warning ? (
                      <span className="ml-auto">
                        <WarningBadge>Low cache hit</WarningBadge>
                      </span>
                    ) : null}
                    <span className="font-mono text-xs tabular-nums">
                      {formatInsightPercent(cacheHit.hitRatio)}
                    </span>
                  </div>
                  <Progress
                    aria-label={`${warning ? "Low cache hit, " : ""}cache hit ratio for ${label}`}
                    density="compact"
                    value={insightProgressValue(cacheHit.hitRatio)}
                    variant={warning ? "warning" : "default"}
                  />
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {formatInsightInteger(cacheHit.heapBlocksHit)} heap hits
                    </span>
                    <span>
                      {formatInsightInteger(cacheHit.heapBlocksRead)} heap reads
                    </span>
                    <span>{formatBytes(cacheHit.totalSizeBytes)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            No table cache data yet.
          </p>
        )}
      </CardContent>
    </CardShell>
  );
}

export { SequentialScanHotspotsCard, TableCacheHitCard };
