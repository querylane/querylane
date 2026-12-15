import { isNonEmptyString, isUnknownArray } from "@/lib/value-guards";

interface PlanNode {
  actualLoops?: number | undefined;
  actualRows?: number | undefined;

  actualTotalMs?: number | undefined;
  children: PlanNode[];
  details: {
    label: string;
    value: string;
  }[];

  exclusiveMs?: number | undefined;
  id: string;

  inclusiveMs?: number | undefined;
  indexName?: string | undefined;
  nodeType: string;

  parallel?: boolean | undefined;
  planRows?: number | undefined;
  relationName?: string | undefined;
  scanIo: { label: string; value: number }[];
  sharedHitBlocks?: number | undefined;
  sharedReadBlocks?: number | undefined;
  totalCost?: number | undefined;
}

interface ExplainPlan {
  executionTimeMs?: number | undefined;
  generatedAdvice?: string | undefined;
  planningTimeMs?: number | undefined;
  root: PlanNode;
  suppliedAdvice?: string | undefined;
}

type JsonRecord = Record<string, unknown>;

const SCAN_IO_KEYS = [
  "I/O Count",
  "I/O Waits",
  "Average I/O Size",
  "Average I/Os In Progress",
  "Average Prefetch Distance",
  "Max Prefetch Distance",
  "Prefetch Capacity",
];

const DETAIL_KEYS_TO_SKIP = new Set([
  "Actual Loops",
  "Actual Rows",
  "Actual Total Time",
  "Index Name",
  "Node Type",
  "Plan Rows",
  "Plans",
  "Relation Name",
  "Total Cost",
  ...SCAN_IO_KEYS,
]);

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !isUnknownArray(value);

const numberField = (record: JsonRecord, key: string) => {
  const value = record[key];

  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
};

const stringField = (record: JsonRecord, key: string) => {
  const value = record[key];

  return isNonEmptyString(value) ? value : undefined;
};

const formatDetailValue = (value: unknown) => {
  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return JSON.stringify(value);
};

const buildDetails = (record: JsonRecord) =>
  Object.entries(record).flatMap(([label, value]) =>
    DETAIL_KEYS_TO_SKIP.has(label)
      ? []
      : [{ label, value: formatDetailValue(value) }]
  );

const buildNode = (record: JsonRecord, id: string) => {
  const { Plans: rawChildren, Workers: workers } = record;

  const children: PlanNode[] = isUnknownArray(rawChildren)
    ? rawChildren.flatMap((child, index) =>
        isRecord(child) ? [buildNode(child, `${id}.${index}`)] : []
      )
    : [];

  const actualLoops = numberField(record, "Actual Loops");
  const actualTotalMs = numberField(record, "Actual Total Time");

  const parallel =
    record["Parallel Aware"] === true ||
    record["Async Capable"] === true ||
    record["Node Type"] === "Gather" ||
    record["Node Type"] === "Gather Merge" ||
    (numberField(record, "Workers Planned") ?? 0) > 0 ||
    (isUnknownArray(workers) && workers.length > 0) ||
    children.some((child) => child.parallel === true);

  let exclusiveMs: number | undefined;

  if (
    actualTotalMs !== undefined &&
    children.every(
      (child) => child.actualTotalMs !== undefined || child.actualLoops === 0
    )
  ) {
    const loops = actualLoops ?? 1;
    const inclusive = actualTotalMs * loops;

    const childTime = children.reduce(
      (sum, child) =>
        sum + (child.actualTotalMs ?? 0) * (child.actualLoops ?? 1),
      0
    );

    exclusiveMs = Math.max(0, inclusive - childTime);
  }

  return {
    actualLoops,
    actualRows: numberField(record, "Actual Rows"),
    actualTotalMs,
    children,
    details: buildDetails(record),
    exclusiveMs,
    id,
    inclusiveMs:
      actualTotalMs === undefined
        ? undefined
        : actualTotalMs * (actualLoops ?? 1),
    parallel,
    sharedHitBlocks: numberField(record, "Shared Hit Blocks"),
    sharedReadBlocks: numberField(record, "Shared Read Blocks"),
    indexName: stringField(record, "Index Name"),
    nodeType: stringField(record, "Node Type") ?? "Unknown",
    planRows: numberField(record, "Plan Rows"),
    relationName: stringField(record, "Relation Name"),
    scanIo: SCAN_IO_KEYS.flatMap((label) => {
      const value = numberField(record, label);

      return value !== undefined && value >= 0 ? [{ label, value }] : [];
    }),
    totalCost: numberField(record, "Total Cost"),
  } satisfies PlanNode;
};

const parsePlanValue = (parsed: unknown) => {
  const first = isUnknownArray(parsed) ? parsed[0] : parsed;

  if (!isRecord(first)) {
    return null;
  }

  const { Plan: planRecord } = first;

  if (!isRecord(planRecord)) {
    return null;
  }

  const root = buildNode(planRecord, "0");

  if (root.parallel) {
    for (const node of flattenPlan(root)) {
      node.exclusiveMs = undefined;
    }
  }

  return {
    executionTimeMs: numberField(first, "Execution Time"),
    generatedAdvice: stringField(first, "Generated Plan Advice")?.trim(),
    planningTimeMs: numberField(first, "Planning Time"),
    root,
    suppliedAdvice: stringField(first, "Supplied Plan Advice")?.trim(),
  } satisfies ExplainPlan | null;
};

const parseExplainPlan = (planJson: string) => {
  let parsed: unknown;

  try {
    parsed = JSON.parse(planJson);
  } catch {
    return null;
  }

  return parsePlanValue(parsed);
};

const flattenPlan: (node: PlanNode) => PlanNode[] = (node) =>
  [node, ...node.children.flatMap(flattenPlan)] satisfies PlanNode[];

const planNodeTitle = (node: PlanNode) =>
  node.nodeType +
  (isNonEmptyString(node.relationName) ? ` on ${node.relationName}` : "") +
  (isNonEmptyString(node.indexName) ? ` using ${node.indexName}` : "");

export type { ExplainPlan, PlanNode };

export { flattenPlan, parseExplainPlan, planNodeTitle };
