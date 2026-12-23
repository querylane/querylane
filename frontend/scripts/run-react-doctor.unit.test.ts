import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@rstest/core";

const bun = spawnSync("which", ["bun"], { encoding: "utf-8" }).stdout.trim();

test.each([{ output: "not JSON" }, { output: "{}" }])(
  "rejects a successful Doctor subprocess without a valid report: $output",
  ({ output }) => {
    const root = mkdtempSync(join(tmpdir(), "querylane-doctor-"));
    try {
      const bin = join(root, "bin");
      mkdirSync(bin);
      const stub = join(bin, "bun");
      writeFileSync(stub, `#!/bin/sh\nprintf '%s' '${output}'\n`);
      chmodSync(stub, 0o755);
      const result = spawnSync(
        bun,
        [join(import.meta.dirname, "run-react-doctor.ts")],
        {
          cwd: root,
          encoding: "utf-8",
          env: { PATH: bin },
        }
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Could not parse React Doctor JSON output"
      );
    } finally {
      rmSync(root, { recursive: true });
    }
  }
);

const project = {
  analyzedFileCount: 3,
  complete: true,
  scannedFileCount: 3,
  skippedChecks: [],
};

const incomplete = { ...project, complete: false };
const partialLint = { "lint:partial": "worker failed" };
const socketTimeout = {
  ...incomplete,
  skippedChecks: ["supply-chain"],
  skippedCheckReasons: { "supply-chain": "timeout" },
};

test.each([
  { name: "complete scan", state: "success" },
  { name: "local scan", state: "success", local: true },
  {
    name: "local scan missing maintainability checks",
    expectedMessage: "Skipped checks: maintainability",
    state: "failure",
    local: true,
    projects: [{ ...incomplete, skippedChecks: ["maintainability"] }],
  },
  { name: "subprocess failure", state: "failure", exitCode: 1 },
  { name: "warning with a zero exit", state: "failure", warningCount: 1 },
  { name: "empty scan", state: "failure", projects: [] },
  {
    name: "skipped project",
    state: "failure",
    skippedProjects: [{ directory: "ui" }],
  },
  { name: "changed files only", state: "failure", mode: "changed" },
  { name: "no React project", state: "failure", reactDetected: false },
  {
    name: "no files",
    state: "failure",
    projects: [{ ...project, analyzedFileCount: 0, scannedFileCount: 0 }],
  },
  { name: "incomplete scan", state: "failure", projects: [incomplete] },
  {
    name: "partial lint",
    state: "failure",
    projects: [{ ...incomplete, skippedCheckReasons: partialLint }],
  },
  {
    name: "skipped graph",
    state: "failure",
    projects: [{ ...incomplete, skippedChecks: ["dead-code"] }],
  },
  {
    name: "skipped lint",
    state: "failure",
    projects: [project, { ...incomplete, skippedChecks: ["lint"] }],
  },
  {
    name: "advisory Socket timeout",
    state: "success",
    projects: [socketTimeout],
  },
  {
    name: "Socket timeout with missing files",
    state: "failure",
    projects: [{ ...socketTimeout, analyzedFileCount: 1 }],
  },
  {
    name: "Socket timeout with partial lint",
    state: "failure",
    projects: [{ ...socketTimeout, skippedCheckReasons: partialLint }],
  },
])(
  "reports $state for $name",
  ({
    exitCode = 0,
    expectedMessage = "Analyzed files:",
    local = false,
    state,
    warningCount = 0,
    mode = "full",
    projects = [project],
    reactDetected = true,
    skippedProjects = [],
  }) => {
    const root = mkdtempSync(join(tmpdir(), "querylane-doctor-status-"));
    try {
      const bin = join(root, "bin");
      mkdirSync(bin);
      const report = {
        ok: true,
        error: null,
        mode,
        projects,
        reactDetected,
        skippedProjects,
        diagnostics:
          warningCount === 0
            ? []
            : [{ severity: "warning", message: "Blocking warning" }],
        summary: {
          errorCount: 0,
          warningCount,
          affectedFileCount: warningCount,
          totalDiagnosticCount: warningCount,
        },
      };
      const stub = join(bin, "bun");
      writeFileSync(
        stub,
        `#!/bin/sh\nprintf '%s' "$*" > invocation\nprintf '%s' '${JSON.stringify(report)}'\nexit ${exitCode}\n`
      );
      chmodSync(stub, 0o755);
      const event = join(root, "event.json");
      writeFileSync(
        event,
        JSON.stringify({
          pull_request: { number: 1, head: { sha: "fixture" } },
        })
      );
      const status = join(root, "status.json");
      const preload = join(root, "github.mjs");
      writeFileSync(
        preload,
        `import { writeFileSync } from "node:fs";
globalThis.fetch = (url, init) => {
  if (url.includes("/statuses/")) writeFileSync(${JSON.stringify(status)}, init.body);
  return Promise.resolve(new Response(init.method === "GET" ? "[]" : "{}"));
};`
      );
      const result = spawnSync(
        bun,
        [
          "--preload",
          preload,
          join(import.meta.dirname, "run-react-doctor.ts"),
          ...(local ? [] : ["--publish"]),
        ],
        {
          cwd: root,
          encoding: "utf-8",
          env: {
            PATH: bin,
            GITHUB_API_URL: "http://127.0.0.1:1",
            GITHUB_TOKEN: "test-fixture-token",
            GITHUB_REPOSITORY: "fixture/repo",
            GITHUB_EVENT_PATH: event,
            GITHUB_STEP_SUMMARY: join(root, "summary.md"),
          },
        }
      );
      const passed = state === "success";
      expect(result.status, result.stdout + result.stderr).toBe(passed ? 0 : 1);
      expect(result.stdout.includes("found no new issues")).toBe(passed);
      expect(readFileSync(join(root, "invocation"), "utf8")).toBe(
        "react-doctor . -y --scope full --blocking warning --no-respect-inline-disables --supply-chain --no-score --json --json-compact"
      );
      expect(existsSync(join(root, "summary.md"))).toBe(!local);
      expect(result.stdout).toContain(expectedMessage);
      const published: unknown = existsSync(status)
        ? JSON.parse(readFileSync(status, "utf8"))
        : null;
      expect(published).toEqual(
        local ? null : expect.objectContaining({ state })
      );
    } finally {
      rmSync(root, { recursive: true });
    }
  }
);
