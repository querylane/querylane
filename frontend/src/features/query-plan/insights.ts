import { formatCount } from "@/features/sql-workbench/display-format";
import { isNonEmptyString } from "@/lib/value-guards";
import type { PlanNode } from "./explain-plan-model";

const ROW_ESTIMATE_THRESHOLD = 10;
const HEAVY_FILTER_MIN_ROWS = 1000;
const HEAVY_FILTER_RATIO = 0.9;
const PERCENT = 100;

function rowEstimateLabel(actual: number, estimated: number) {
  if (actual === estimated) {
    return undefined;
  }

  if (actual === 0) {
    return estimated >= ROW_ESTIMATE_THRESHOLD ? "No rows returned" : undefined;
  }

  if (estimated === 0) {
    return actual >= ROW_ESTIMATE_THRESHOLD
      ? "Rows not anticipated"
      : undefined;
  }

  const ratio = actual / estimated;

  if (ratio >= ROW_ESTIMATE_THRESHOLD) {
    return `${formatCount(Math.round(ratio))}× more rows`;
  }

  if (ratio <= 1 / ROW_ESTIMATE_THRESHOLD) {
    return `${formatCount(Math.round(1 / ratio))}× fewer rows`;
  }

  return undefined;
}

interface PlanInsight {
  detail: string;
  label: string;
}

function rowEstimateInsights(node: PlanNode) {
  const { actualRows: actual, planRows: estimated } = node;

  if (
    node.nodeType !== "BitmapAnd" &&
    node.nodeType !== "BitmapOr" &&
    actual !== undefined &&
    estimated !== undefined
  ) {
    const label = rowEstimateLabel(actual, estimated);

    if (isNonEmptyString(label)) {
      return [
        {
          label,
          detail: `${formatCount(actual)} actual / ${formatCount(estimated)} estimated per loop. Check statistics and predicates.`,
        },
      ] satisfies PlanInsight[];
    }
  }

  return [] satisfies PlanInsight[];
}

function filterInsights(node: PlanNode) {
  const removed = Number(
    node.details.find((detail) => detail.label === "Rows Removed by Filter")
      ?.value ?? 0
  );

  const inspected = removed + (node.actualRows ?? 0);

  if (
    node.actualRows !== undefined &&
    removed >= HEAVY_FILTER_MIN_ROWS &&
    removed / inspected >= HEAVY_FILTER_RATIO
  ) {
    return [
      {
        label: `${((PERCENT * removed) / inspected).toFixed(1)}% filtered`,
        detail: `${formatCount(removed)} rows removed per loop. Inspect the filter and scan conditions.`,
      },
    ] satisfies PlanInsight[];
  }

  return [] satisfies PlanInsight[];
}

function planNodeInsights(node: PlanNode) {
  if (node.actualLoops === 0) {
    return [] satisfies PlanInsight[];
  }

  const insights: PlanInsight[] = [];

  const diskSort = node.details.some(
    (detail) => detail.label === "Sort Space Type" && detail.value === "Disk"
  );

  const batchedHash = node.details.some(
    (detail) => detail.label === "Hash Batches" && Number(detail.value) > 1
  );

  if (diskSort || batchedHash) {
    insights.push({
      label: diskSort ? "Sort spilled to disk" : "Hash used multiple batches",
      detail: diskSort
        ? "The sort exceeded its available memory. Inspect sort space and temporary blocks below."
        : "The hash table used multiple batches. Inspect memory usage and temporary blocks below.",
    });
  }

  return [
    ...rowEstimateInsights(node),
    ...insights,
    ...filterInsights(node),
  ] satisfies PlanInsight[];
}

export { planNodeInsights };
