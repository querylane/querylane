#!/usr/bin/env bun

import process from "node:process";
import { isNonEmptyString } from "../../src/lib/value-guards";

const BYTES_PER_KIB = 1024;
const BUILD_REAL_TIME_BUDGET_MS = 5500;

const DATA_EXPLORER_COLD_PAYLOAD_BUDGET_KIB = 64;
const DATA_EXPLORER_DIRECT_READY_BUDGET_MS = 1200;
const DATA_EXPLORER_OVERVIEW_CLICK_BUDGET_MS = 1000;
const FAILURE_EXIT_CODE = 1;
const SUCCESS_EXIT_CODE = 0;

type PerformanceMetricName =
  | "build-real-ms"
  | "data-explorer-cold-payload-gzip-bytes"
  | "data-explorer-direct-ready-ms"
  | "data-explorer-overview-click-ms";

type PerformanceMetricUnit = "bytes" | "ms";

const FRONTEND_PERF_BUDGETS: Readonly<Record<PerformanceMetricName, number>> = {
  "build-real-ms": BUILD_REAL_TIME_BUDGET_MS,
  "data-explorer-cold-payload-gzip-bytes":
    DATA_EXPLORER_COLD_PAYLOAD_BUDGET_KIB * BYTES_PER_KIB,
  "data-explorer-direct-ready-ms": DATA_EXPLORER_DIRECT_READY_BUDGET_MS,
  "data-explorer-overview-click-ms": DATA_EXPLORER_OVERVIEW_CLICK_BUDGET_MS,
};

const FRONTEND_PERF_LABELS = {
  "build-real-ms": "Frontend build real time",
  "data-explorer-cold-payload-gzip-bytes": "Data Explorer cold payload",
  "data-explorer-direct-ready-ms": "Data Explorer direct ready",
  "data-explorer-overview-click-ms": "Data Explorer overview click",
} as const satisfies Record<PerformanceMetricName, string>;

const FRONTEND_PERF_UNITS = {
  "build-real-ms": "ms",
  "data-explorer-cold-payload-gzip-bytes": "bytes",
  "data-explorer-direct-ready-ms": "ms",
  "data-explorer-overview-click-ms": "ms",
} as const satisfies Record<PerformanceMetricName, PerformanceMetricUnit>;

interface PerformanceBudgetResult {
  actual: number;
  budget: number;
  label: string;
  ok: boolean;
  unit: PerformanceMetricUnit;
}

const isPerformanceMetricName = (
  value: string
): value is PerformanceMetricName =>
  Object.hasOwn(FRONTEND_PERF_BUDGETS, value);

const evaluatePerformanceBudget: (
  metric: PerformanceMetricName,
  actual: number
) => PerformanceBudgetResult = (metric, actual) => {
  const budget = FRONTEND_PERF_BUDGETS[metric];

  return {
    actual,
    budget,
    label: FRONTEND_PERF_LABELS[metric],
    ok: actual <= budget,
    unit: FRONTEND_PERF_UNITS[metric],
  };
};

const formatBudgetValue = (value: number, unit: PerformanceMetricUnit) => {
  if (unit === "bytes") {
    return `${(value / BYTES_PER_KIB).toFixed(1)} KiB (${value} B)`;
  }

  return `${Math.ceil(value)} ms`;
};

const formatPerformanceBudgetResult = (result: PerformanceBudgetResult) => {
  const comparison = result.ok ? "<=" : ">";

  return `${result.label}: ${formatBudgetValue(result.actual, result.unit)} ${comparison} ${formatBudgetValue(result.budget, result.unit)}`;
};

const runPerformanceBudgetCli = () => {
  const [metric, measurement] = process.argv.slice(2);
  const actual = Number(measurement);

  if (
    !(
      isNonEmptyString(metric) &&
      isPerformanceMetricName(metric) &&
      Number.isFinite(actual)
    ) ||
    actual <= 0
  ) {
    console.error(
      `Usage: task perf:check -- <${Object.keys(FRONTEND_PERF_BUDGETS).join("|")}> <actual>`
    );

    return FAILURE_EXIT_CODE;
  }

  const result = evaluatePerformanceBudget(metric, actual);

  console.log(formatPerformanceBudgetResult(result));

  return result.ok ? SUCCESS_EXIT_CODE : FAILURE_EXIT_CODE;
};

if (import.meta.main) {
  process.exitCode = runPerformanceBudgetCli();
}

export const EXPLORER_MEASUREMENT = "Data Explorer overview click";

export { evaluatePerformanceBudget, formatPerformanceBudgetResult };
