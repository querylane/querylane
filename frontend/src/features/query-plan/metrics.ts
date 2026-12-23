import type { PlanNode } from "./explain-plan-model";

type PlanMetric = "self" | "time" | "rows" | "buffers" | "cost";

const planMetricValue = (node: PlanNode, metric: PlanMetric) => {
  switch (metric) {
    case "self": {
      return node.exclusiveMs;
    }
    case "time": {
      return node.inclusiveMs;
    }
    case "rows": {
      return node.actualRows ?? node.planRows;
    }
    case "buffers": {
      return node.sharedHitBlocks === undefined &&
        node.sharedReadBlocks === undefined
        ? undefined
        : (node.sharedHitBlocks ?? 0) + (node.sharedReadBlocks ?? 0);
    }
    case "cost": {
      return node.totalCost;
    }
    default: {
      return metric satisfies never;
    }
  }
};

const METRICS = [
  {
    value: "self",
    label: "Self time",
    heading: "Self time ≈",
    hint: "Estimated; not a timeline",
  },
  {
    value: "time",
    label: "Total time",
    heading: "Time × loops",
    hint: "Includes children; not a timeline",
  },
  { value: "rows", label: "Rows", heading: "Rows / loop", hint: "Per loop" },
  {
    value: "buffers",
    label: "Shared buffers",
    heading: "Shared blocks",
    hint: "Hits + reads, including children",
  },
  {
    value: "cost",
    label: "Estimated cost",
    heading: "Est. cost",
    hint: "Planner units, including children",
  },
] as const;

const defaultPlanMetric = (nodes: PlanNode[], analyze: boolean) => {
  if (!analyze) {
    return "cost";
  }

  if (nodes.some((node) => node.exclusiveMs !== undefined)) {
    return "self";
  }

  if (nodes.some((node) => node.inclusiveMs !== undefined)) {
    return "time";
  }

  return "cost";
};

const largestMetricNode = (nodes: PlanNode[], metric: PlanMetric) => {
  let largest: PlanNode | undefined;
  let highest = 0;

  for (const node of nodes) {
    const value = planMetricValue(node, metric) ?? 0;

    if (!(value > highest)) {
      continue;
    }

    highest = value;

    largest = node;
  }

  return largest;
};

export type { PlanMetric };

export { defaultPlanMetric, largestMetricNode, METRICS, planMetricValue };
