import { Rows3, Table2, Trash2 } from "lucide-react";
import {
  formatCatalogCount,
  formatCatalogMeasure,
  lastValue,
} from "@/components/console-pages/database/overview/catalog-measures";
import {
  DeltaChip,
  KpiTile,
  ValueSkeleton,
} from "@/components/console-pages/layout/metric-display";
import { formatRows } from "@/features/data-explorer/format-rows";
import type { DatabaseCatalogResult } from "@/hooks/api/database/catalog/model";
import { sparklineValues } from "@/lib/metrics/series";
import { formatTrend } from "@/lib/metrics/trend";
import type { MetricSeries } from "@/protogen/querylane/console/v1alpha1/metrics_pb";

function DatabaseKpiTiles({
  catalog,
  deadTuplesSeries,
  isPending,
  liveTuplesSeries,
}: {
  catalog: DatabaseCatalogResult | undefined;
  deadTuplesSeries: MetricSeries | undefined;
  isPending: boolean;
  liveTuplesSeries: MetricSeries | undefined;
}) {
  const totals = catalog?.totals;
  const objectsPartial = Boolean(catalog?.coverage.objectsPartial);
  const deadValues = sparklineValues(deadTuplesSeries);
  const deadNow = lastValue(deadValues);
  const liveTrend = formatTrend(liveTuplesSeries?.delta);
  const deadTrend = formatTrend(deadTuplesSeries?.delta);
  const pending = isPending ? <ValueSkeleton /> : null;

  const tableCount = totals
    ? formatCatalogCount(totals.tableCount, objectsPartial)
    : "Not loaded";

  const rowCount = totals
    ? formatCatalogMeasure(formatRows(totals.estimatedRows), objectsPartial)
    : "Not loaded";

  return (
    <>
      <KpiTile
        caption={
          totals
            ? `${formatCatalogCount(totals.viewCount, objectsPartial)} views`
            : undefined
        }
        className="md:col-span-4"
        icon={Table2}
        label="Tables"
        value={pending ?? tableCount}
      />
      <KpiTile
        caption="estimated, across user tables"
        className="md:col-span-4"
        delta={liveTrend ? <DeltaChip suffix="24h" trend={liveTrend} /> : null}
        icon={Rows3}
        label="Rows"
        sparklineValues={sparklineValues(liveTuplesSeries)}
        value={pending ?? rowCount}
      />
      <KpiTile
        caption={deadNow === 0 ? "nothing awaiting vacuum" : "awaiting vacuum"}
        className="md:col-span-4"
        delta={
          deadTrend ? (
            <DeltaChip
              polarity="lower-is-better"
              suffix="24h"
              trend={deadTrend}
            />
          ) : null
        }
        icon={Trash2}
        label="Dead tuples"
        sparklineValues={deadValues}
        value={deadNow === null ? "Not reported" : formatRows(deadNow)}
      />
    </>
  );
}

export { DatabaseKpiTiles };
