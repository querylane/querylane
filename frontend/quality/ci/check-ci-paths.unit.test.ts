import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import { beforeAll, expect, test } from "@rstest/core";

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

const backendPaths = Array.from(
  { length: 350 },
  (_, index) => `backend/file-${index}.go`
);

const inputs = [
  ...[
    "biome.json",
    "bunfig.toml",
    ".gitignore",
    "package.json",
    ".github/workflows/frontend-ci.yml",
    ".github/workflows/release.yml",
    ".github/workflows/frontend-lighthouse.yml",
    ".github/workflows/frontend-browser-smoke.yml",
  ].map((path) => ({ name: path, paths: [path], expected: true })),
  {
    name: "newline in UI path past the first 350 files",
    paths: [...backendPaths, "frontend/src/new\nfile.ts"],
    expected: true,
  },
  { name: "only backend changes", paths: backendPaths, expected: false },
  { name: "unchanged tree", paths: [], expected: false },
];

function failedDiff() {
  const directory = mkdtempSync(join(tmpdir(), "querylane-ci-paths-"));
  const output = join(directory, "output");

  try {
    const result = spawnSync(
      "bash",
      [join(import.meta.dirname, "detect-changes.sh")],
      {
        cwd: new URL("../../", import.meta.url),
        encoding: "utf8",
        env: {
          ...env,
          RUNNER_TEMP: directory,
          GITHUB_OUTPUT: output,
          BASE_SHA: "missing-base-ref-for-policy-check",
          HEAD_SHA: "HEAD",
        },
      }
    );

    return {
      result,
      output: existsSync(output) ? readFileSync(output, "utf8") : "",
    };
  } finally {
    rmSync(directory, { recursive: true });
  }
}

const decisions = new Map<string, string>();
let failure: ReturnType<typeof failedDiff>;

beforeAll(() => {
  for (const { name, paths } of inputs) {
    decisions.set(name, detect(paths));
  }

  failure = failedDiff();
});

test.each(inputs)(
  "detects NUL-delimited CI paths: $name",
  ({ name, expected }) => {
    expect(decisions.get(name)).toBe(`frontend=${String(expected)}\n`);
  }
);

test("a failed git diff cannot emit a successful skip decision", () => {
  expect(failure.result.error).toBeUndefined();
  expect(failure.result.status).not.toBe(0);
  expect(failure.output).toBe("");
});
