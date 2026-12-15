import { once } from "node:events";
import nodePath from "node:path";
import process, { stdout } from "node:process";
import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
} from "playwright/types/testReporter";

import { verifyExplorerBudgets } from "../quality/performance/explorer-budget";
import { e2eEnv } from "./env";

const SLOW_TEST_LIMIT = 15;
const MS_PER_SECOND = 1000;
const FAILURE_OUTPUT_LIMIT = 4000;

type TestStatus = TestResult["status"];

interface CompletedTest {
  duration: number;
  file: string;
  status: TestStatus;
  title: string;
}

const formatDuration = (ms: number) => {
  if (ms >= MS_PER_SECOND) {
    return `${(ms / MS_PER_SECOND).toFixed(1)}s`;
  }

  return `${Math.round(ms)}ms`;
};

const formatTitle = (test: TestCase) => {
  const fileName = nodePath.basename(test.location.file);

  return test
    .titlePath()
    .filter((part) => Boolean(part && part !== fileName))
    .join(" › ");
};

const statusLabel = (status: TestStatus) => {
  switch (status) {
    case "passed": {
      return "PASS";
    }
    case "failed":
    case "timedOut":
    case "interrupted": {
      return "FAIL";
    }
    case "skipped": {
      return "SKIP";
    }
    default: {
      return "FAIL";
    }
  }
};

const writeLine = (line = "") => {
  stdout.write(`${line}\n`);
};

const truncate = (value: string) => {
  if (value.length <= FAILURE_OUTPUT_LIMIT) {
    return value;
  }

  return `${value.slice(0, FAILURE_OUTPUT_LIMIT)}\n… truncated …`;
};

class LlmReporter implements Reporter {
  private readonly explorerSamples: TestResult["attachments"][] = [];
  private readonly completed: CompletedTest[] = [];
  private readonly failed: {
    output: string;
    title: string;
  }[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    if (test.tags.includes("@explorer-budget")) {
      this.explorerSamples.push(result.attachments);
    }

    const completed = {
      duration: result.duration,
      file: test.location.file.replace(`${process.cwd()}/`, ""),
      status: result.status,
      title: formatTitle(test),
    } satisfies CompletedTest;

    this.completed.push(completed);

    writeLine(
      `${statusLabel(completed.status)} ${formatDuration(completed.duration)} ${completed.file} › ${completed.title}`
    );

    if (result.status === "failed" || result.status === "timedOut") {
      const output = result.error?.stack ?? result.error?.message ?? "No error";

      this.failed.push({ output: truncate(output), title: completed.title });
    }
  }

  async onEnd(result: FullResult) {
    const withinBudget = verifyExplorerBudgets(
      this.explorerSamples,
      e2eEnv.QUERYLANE_REQUIRE_EXPLORER_BUDGET
    );

    const status =
      !withinBudget && result.status === "passed" ? "failed" : result.status;

    const passed = this.completed.filter((test) => test.status === "passed");
    const skipped = this.completed.filter((test) => test.status === "skipped");

    const failed = this.completed.filter(
      (test) => test.status !== "passed" && test.status !== "skipped"
    );

    const slowest = [...this.completed]
      .toSorted((left, right) => right.duration - left.duration)
      .slice(0, SLOW_TEST_LIMIT);

    writeLine();

    writeLine(
      `Playwright e2e summary: status=${status} total=${this.completed.length} passed=${passed.length} failed=${failed.length} skipped=${skipped.length} duration=${formatDuration(result.duration)}`
    );

    writeLine(`Slowest ${Math.min(SLOW_TEST_LIMIT, slowest.length)} tests:`);

    for (const [index, test] of slowest.entries()) {
      writeLine(
        `${index + 1}. ${formatDuration(test.duration)} ${test.file} › ${test.title}`
      );
    }

    if (this.failed.length > 0) {
      writeLine();

      writeLine("Failures:");

      for (const failure of this.failed) {
        writeLine(`- ${failure.title}`);

        writeLine(failure.output);
      }
    }

    if (stdout.writableNeedDrain) {
      await once(stdout, "drain");
    }

    return { status };
  }
}

export default LlmReporter;
