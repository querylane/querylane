import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@rstest/core";

test("unavailable baseline is explicit and an existing receipt cannot be reused", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "react-profile-cli-"));
  const input = path.join(directory, "manifest.json");
  const output = path.join(directory, "evidence");
  writeFileSync(
    input,
    JSON.stringify({
      machine: "control",
      configDigest: "c".repeat(64),
      head: {
        mode: "react-profile",
        url: "http://127.0.0.1:4191",
        revision: "a".repeat(40),
        sourceDigest: "b".repeat(64),
        artifactDigest: "d".repeat(64),
      },
    })
  );
  const run = () =>
    spawnSync("bun", ["scripts/react-profile.ts", "collect", input, output], {
      cwd: path.resolve(import.meta.dirname, ".."),
      encoding: "utf8",
    });
  try {
    expect(run().status).toBe(2);
    expect(
      JSON.parse(readFileSync(path.join(output, "comparison.json"), "utf8"))
    ).toMatchObject({ status: "baseline-unavailable" });
    expect(run().status).toBe(3);
    const frontendRoot = path.resolve(import.meta.dirname, "..");
    const traversal = spawnSync(
      "bun",
      [
        "scripts/react-profile.ts",
        "collect",
        input,
        path.join("/tmp", "..", frontendRoot, "dist"),
      ],
      {
        cwd: frontendRoot,
        encoding: "utf8",
      }
    );
    expect(traversal.status).toBe(3);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects invalid compare evidence and extra positional CLI arguments with exit code 3", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "react-profile-cli-args-"));
  const frontendRoot = path.resolve(import.meta.dirname, "..");
  const emptyReports = path.join(directory, "empty-reports.json");
  const invalidOutput = path.join(directory, "invalid-output");
  const extraArgOutput = path.join(directory, "extra-arg-output");
  writeFileSync(emptyReports, "[]");
  try {
    const emptyResult = spawnSync(
      "bun",
      ["scripts/react-profile.ts", "compare", emptyReports, invalidOutput],
      {
        cwd: frontendRoot,
        encoding: "utf8",
      }
    );
    expect(emptyResult.status).toBe(3);
    expect(existsSync(path.join(invalidOutput, "comparison.json"))).toBe(false);

    const extraArgResult = spawnSync(
      "bun",
      [
        "scripts/react-profile.ts",
        "compare",
        emptyReports,
        extraArgOutput,
        "unexpected-extra-arg",
      ],
      {
        cwd: frontendRoot,
        encoding: "utf8",
      }
    );
    expect(extraArgResult.status).toBe(3);
    expect(extraArgResult.stderr).toContain("Usage:");
    expect(existsSync(extraArgOutput)).toBe(false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
