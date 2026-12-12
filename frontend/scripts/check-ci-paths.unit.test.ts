import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import { expect, test } from "@rstest/core";

const DETECTION_SCRIPT = / {8}run: \|\n(?<script>(?: {10}.+\n)+)/u;
const INDENT = /^ {10}/gmu;

function detect(paths: string[]) {
  return execFileSync(
    "bash",
    [join(import.meta.dirname, "frontend-changes.sh")],
    {
      encoding: "utf8",
      input: [...paths, ""].join("\0"),
    }
  );
}

test("root policy files cannot evade UI checks by using another config filename", () => {
  for (const path of [
    "biome.json",
    "bunfig.toml",
    ".gitignore",
    "package.json",
  ]) {
    expect(detect([path])).toBe("frontend=true\n");
  }
});

test("checks all NUL-delimited paths without a changed-file count limit", () => {
  const paths = Array.from(
    { length: 350 },
    (_, index) => `backend/file-${index}.go`
  );
  expect(detect([...paths, "frontend/src/new\nfile.ts"])).toBe(
    "frontend=true\n"
  );
  expect(detect([".github/workflows/frontend-ci.yml"])).toBe("frontend=true\n");
  expect(detect([".github/workflows/frontend-lighthouse.yml"])).toBe(
    "frontend=true\n"
  );
  expect(detect([".github/workflows/frontend-browser-smoke.yml"])).toBe(
    "frontend=true\n"
  );
  expect(detect(paths)).toBe("frontend=false\n");
  expect(detect([])).toBe("frontend=false\n");
});

test("a failed git diff cannot emit a successful skip decision", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/frontend-ci.yml", import.meta.url),
    "utf8"
  );
  const { script } = DETECTION_SCRIPT.exec(workflow)?.groups ?? {};
  if (typeof script !== "string") {
    throw new TypeError("Missing workflow change-detection script");
  }
  const directory = mkdtempSync(join(tmpdir(), "querylane-ci-paths-"));
  const output = join(directory, "output");
  try {
    const result = spawnSync("bash", ["-c", script.replaceAll(INDENT, "")], {
      cwd: new URL("../../", import.meta.url),
      encoding: "utf8",
      env: {
        ...env,
        RUNNER_TEMP: directory,
        GITHUB_OUTPUT: output,
        BASE_SHA: "missing-base-ref-for-policy-check",
        HEAD_SHA: "HEAD",
      },
    });
    expect(result.error).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(existsSync(output) ? readFileSync(output, "utf8") : "").toBe("");
  } finally {
    rmSync(directory, { recursive: true });
  }
});
