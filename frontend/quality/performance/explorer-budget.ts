import type { TestResult } from "playwright/types/testReporter";
import { z } from "zod";
import {
  EXPLORER_MEASUREMENT,
  evaluatePerformanceBudget,
  formatPerformanceBudgetResult,
} from "./perf-budgets";

const measurement = z.object({
  readyMs: z.number().positive(),
  payloadGzipBytes: z.int().positive(),
});

const explorerBudgets = (attachments: TestResult["attachments"]) => {
  const [sample, extra] = attachments.filter(
    ({ name }) => name === EXPLORER_MEASUREMENT
  );

  if (!sample?.body || extra || sample.contentType !== "application/json") {
    throw new Error(
      "Expected exactly one Data Explorer performance measurement"
    );
  }

  const { readyMs, payloadGzipBytes } = measurement.parse(
    JSON.parse(sample.body.toString("utf-8"))
  );

  return [
    evaluatePerformanceBudget("data-explorer-overview-click-ms", readyMs),
    evaluatePerformanceBudget(
      "data-explorer-cold-payload-gzip-bytes",
      payloadGzipBytes
    ),
  ];
};

const verifyExplorerBudgets = (
  samples: TestResult["attachments"][],
  required: boolean
) => {
  if (required && samples.length === 0) {
    console.error("Missing required Data Explorer benchmark");

    return false;
  }

  try {
    const results = samples.flatMap((sample) => explorerBudgets(sample));

    for (const result of results) {
      console.log(formatPerformanceBudgetResult(result));
    }

    return results.every(({ ok }) => ok);
  } catch (error) {
    console.error("Data Explorer benchmark failed:", error);

    return false;
  }
};

export { verifyExplorerBudgets };
