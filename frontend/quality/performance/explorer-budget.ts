import type { TestResult } from "playwright/types/testReporter";
import { z } from "zod";
import {
  EXPLORER_MEASUREMENT,
  evaluatePerformanceBudget,
  formatPerformanceBudgetResult,
} from "./perf-budgets";

const measurement = z.union([
  z.strictObject({ directReadyMs: z.number().positive() }),
  z.strictObject({
    readyMs: z.number().positive(),
    payloadGzipBytes: z.int().positive(),
  }),
]);

const readMeasurement = (attachments: TestResult["attachments"]) => {
  const [sample, extra] = attachments.filter(
    ({ name }) => name === EXPLORER_MEASUREMENT
  );

  if (!sample?.body || extra || sample.contentType !== "application/json") {
    throw new Error(
      "Expected exactly one Data Explorer performance measurement"
    );
  }

  return measurement.parse(JSON.parse(sample.body.toString("utf-8")));
};

const explorerBudgets = (sample: z.infer<typeof measurement>) => {
  if ("directReadyMs" in sample) {
    return [
      evaluatePerformanceBudget(
        "data-explorer-direct-ready-ms",
        sample.directReadyMs
      ),
    ];
  }

  const { readyMs, payloadGzipBytes } = sample;

  return [
    evaluatePerformanceBudget("data-explorer-overview-click-ms", readyMs),
    evaluatePerformanceBudget(
      "data-explorer-cold-payload-gzip-bytes",
      payloadGzipBytes
    ),
  ];
};

const evaluateExplorerBudgets = (
  samples: TestResult["attachments"][],
  required: boolean
) => {
  const measurements = samples.map((sample) => readMeasurement(sample));

  if (
    required &&
    measurements.every((sample) => !("directReadyMs" in sample))
  ) {
    throw new Error("Missing required Data Explorer direct table benchmark");
  }

  if (required && measurements.every((sample) => !("readyMs" in sample))) {
    throw new Error("Missing required Data Explorer overview benchmark");
  }

  return measurements.flatMap((sample) => explorerBudgets(sample));
};

const verifyExplorerBudgets = (
  samples: TestResult["attachments"][],
  required: boolean
) => {
  try {
    const results = evaluateExplorerBudgets(samples, required);

    for (const result of results) {
      console.log(formatPerformanceBudgetResult(result));
    }

    return results.every(({ ok }) => ok);
  } catch (error) {
    console.error("Data Explorer benchmark failed:", error);

    return false;
  }
};

export { evaluateExplorerBudgets, verifyExplorerBudgets };
