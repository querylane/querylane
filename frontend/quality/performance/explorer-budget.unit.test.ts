import { Buffer } from "node:buffer";
import { expect, test } from "@rstest/core";
import { evaluateExplorerBudgets } from "./explorer-budget";
import { EXPLORER_MEASUREMENT } from "./perf-budgets";

const sample = (values: Record<string, number>) => ({
  name: EXPLORER_MEASUREMENT,
  contentType: "application/json",
  body: Buffer.from(JSON.stringify(values)),
});

const overview = sample({ readyMs: 100, payloadGzipBytes: 8192 });
const direct = sample({ directReadyMs: 1200 });

test("a fast overview cannot hide a slow direct table load", () => {
  const results = evaluateExplorerBudgets(
    [[overview], [sample({ directReadyMs: 1201 })]],
    true
  );

  expect(results.filter(({ ok }) => !ok)).toMatchObject([
    { label: "Data Explorer direct ready", actual: 1201, budget: 1200 },
  ]);
});

test("a required run needs both routes; a focused run checks its own samples", () => {
  expect(() => evaluateExplorerBudgets([[overview], [overview]], true)).toThrow(
    "direct table benchmark"
  );

  expect(() => evaluateExplorerBudgets([[direct]], true)).toThrow(
    "overview benchmark"
  );

  expect(evaluateExplorerBudgets([[direct]], false)).toMatchObject([
    { ok: true, actual: 1200 },
  ]);
});

test("each journey must attach one unambiguous measurement", () => {
  expect(() => evaluateExplorerBudgets([[direct, overview]], true)).toThrow(
    "exactly one"
  );

  const both = sample({
    directReadyMs: 10,
    readyMs: 20,
    payloadGzipBytes: 100,
  });

  expect(() => evaluateExplorerBudgets([[both]], false)).toThrow();
});
