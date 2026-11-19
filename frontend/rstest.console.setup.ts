import { afterAll, afterEach } from "@rstest/core";
import { installUnexpectedConsoleIssueGuard } from "./test.console-guard";

installUnexpectedConsoleIssueGuard(afterEach, afterAll);
