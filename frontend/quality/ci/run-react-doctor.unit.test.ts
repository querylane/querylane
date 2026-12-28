import { expect, test } from "@rstest/core";
import { evaluateDoctorOutput } from "./run-react-doctor";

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

const clean = {
  mode: "full",
  projects: [project],
  reactDetected: true,
  ok: true,
  error: null,
  diagnostics: [],
  summary: {
    errorCount: 0,
    warningCount: 0,
    affectedFileCount: 0,
    totalDiagnosticCount: 0,
  },
};

test.each(["not JSON", "{}"])(
  "invalid Doctor output cannot turn CI green: %s",
  (stdout) => {
    expect(() => evaluateDoctorOutput({ status: 0, stdout })).toThrow(
      "Could not parse React Doctor JSON output"
    );
  }
);

test("a clean unscored scan names the reviewed commit without inventing a score", () => {
  const check = evaluateDoctorOutput(
    { stdout: JSON.stringify(clean), status: 0 },
    "1234567890"
  );

  expect(check.state).toBe("success");
  expect(check.markdown).toContain("found no new issues");
  expect(check.markdown).toContain("`1234567`");
  expect(check.markdown).not.toContain("Score:");
});

test("a warning blocks the status and appears in the review even with a zero exit", () => {
  const stdout = JSON.stringify({
    ...clean,
    diagnostics: [
      {
        severity: "warning",
        message: "bad | value",
        filePath: "src/app.tsx",
        line: 4,
      },
    ],
    summary: {
      errorCount: 0,
      warningCount: 1,
      affectedFileCount: 1,
      totalDiagnosticCount: 1,
    },
  });

  const check = evaluateDoctorOutput({ stdout, status: 0 });

  expect(check.state).toBe("failure");
  expect(check.markdown).toContain("found blocking diagnostics");
  expect(check.markdown).toContain("src/app.tsx:4 | bad \\| value");
});

test("a failed scan cannot publish a clean review even with no diagnostics", () => {
  const check = evaluateDoctorOutput({
    status: 1,
    stdout: JSON.stringify(clean),
  });

  expect(check.state).toBe("failure");
  expect(check.markdown).toContain("could not complete");

  expect(
    evaluateDoctorOutput({
      status: 0,
      stdout: JSON.stringify({ ...clean, ok: false, error: "bad config" }),
    }).state
  ).toBe("failure");
});

test.each([
  { name: "missing projects", change: { projects: [] } },
  {
    name: "skipped project",
    change: { skippedProjects: [{ directory: "ui" }] },
  },
  { name: "changed files only", change: { mode: "changed" } },
  { name: "no React project", change: { reactDetected: false } },
  {
    name: "no files",
    change: {
      projects: [{ ...project, analyzedFileCount: 0, scannedFileCount: 0 }],
    },
  },
  { name: "incomplete scan", change: { projects: [incomplete] } },
  {
    name: "partial lint",
    change: { projects: [{ ...incomplete, skippedCheckReasons: partialLint }] },
  },
  {
    name: "skipped graph",
    change: { projects: [{ ...incomplete, skippedChecks: ["dead-code"] }] },
  },
  {
    name: "skipped lint",
    change: { projects: [project, { ...incomplete, skippedChecks: ["lint"] }] },
  },
  {
    name: "skipped maintainability",
    change: {
      projects: [{ ...incomplete, skippedChecks: ["maintainability"] }],
    },
  },
  {
    name: "Socket timeout and missing files",
    change: { projects: [{ ...socketTimeout, analyzedFileCount: 1 }] },
  },
  {
    name: "Socket timeout and partial lint",
    change: {
      projects: [{ ...socketTimeout, skippedCheckReasons: partialLint }],
    },
  },
])("incomplete Doctor scan cannot pass: $name", ({ change }) => {
  const check = evaluateDoctorOutput({
    stdout: JSON.stringify({ ...clean, ...change }),
    status: 0,
  });

  expect(check.state).toBe("failure");
  expect(check.markdown).toContain("could not complete");
});

test("a Socket timeout alone is advisory and visible", () => {
  const check = evaluateDoctorOutput({
    stdout: JSON.stringify({ ...clean, projects: [socketTimeout] }),
    status: 0,
  });

  expect(check.state).toBe("success");
  expect(check.markdown).toContain("Analyzed files: 3");
  expect(check.markdown).toContain("Skipped checks: supply-chain");
});
