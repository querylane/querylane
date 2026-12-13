import { expect, test } from "@rstest/core";
import { evaluateDoctorOutput } from "./run-react-doctor-ci";

const clean = {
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
