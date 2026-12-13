import { afterAll, afterEach, beforeEach } from "@rstest/core";
import { installUnexpectedConsoleIssueGuard } from "./test.console-guard";

beforeEach(({ expect, task }) => {
  if (task.retryCount > 0) {
    throw new Error("Rstest retries are not allowed. Fix the first failure.");
  }

  expect.hasAssertions();
});

installUnexpectedConsoleIssueGuard(afterEach, afterAll);
