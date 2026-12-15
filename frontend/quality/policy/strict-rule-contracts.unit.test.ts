import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { beforeAll, expect, test } from "@rstest/core";
import { z } from "zod";

const frontend = nodePath.resolve(import.meta.dirname, "../..");

const diagnosticSchema = z.object({
  diagnostics: z.array(z.object({ code: z.string() })),
});

const probeRules = () => {
  const directory = realpathSync(
    mkdtempSync(nodePath.join(tmpdir(), "querylane-rule-contracts-"))
  );

  const lint = (name: string, source: string) => {
    const file = nodePath.join(directory, "src", name);

    writeFileSync(file, source);

    writeFileSync(
      nodePath.join(directory, "tsconfig.json"),
      JSON.stringify({
        extends: nodePath.join(frontend, "tsconfig.json"),
        files: [file],
        include: [],
        references: [],
      })
    );

    return spawnSync(
      nodePath.join(frontend, "node_modules/.bin/oxlint"),
      [
        "--config",
        nodePath.join(frontend, "oxlint.config.ts"),
        "--type-aware",
        "--deny-warnings",
        "--disable-nested-config",
        "--format",
        "json",
        file,
      ],
      { cwd: directory, encoding: "utf-8" }
    );
  };

  try {
    mkdirSync(nodePath.join(directory, "src"));

    symlinkSync(
      nodePath.join(frontend, "node_modules"),
      nodePath.join(directory, "node_modules"),
      "dir"
    );

    const invalid = lint(
      "probe.spec.ts",
      `import { setTimeout as sleep } from "node:timers/promises";
import { test } from "@rstest/core";

// Wait and assume completion.
export function run(work: () => Promise<unknown>): void {
  const current = performance.now();
  work();
  console.log(current);
}

test("waits for work", async () => {
  await sleep(50);
});`
    );

    const valid = lint(
      "probe.unit.test.ts",
      `export const run = async (ready: Promise<void>) => {
  await ready;

  return 1;
}`
    );

    return { invalid, valid };
  } finally {
    rmSync(directory, { recursive: true });
  }
};

let probes: ReturnType<typeof probeRules>;

beforeAll(() => {
  probes = probeRules();
});

test("the installed plugin rejects structural, style, test and type violations alongside typed Oxlint", () => {
  const { invalid, valid } = probes;

  expect(invalid.status, invalid.stdout + invalid.stderr).toBe(1);

  const report = diagnosticSchema.parse(JSON.parse(invalid.stdout));

  expect(report.diagnostics.map(({ code }) => code)).toEqual(
    expect.arrayContaining([
      "eslint(func-style)",
      "landmines(test-file-names)",
      "landmines(no-comments)",
      "landmines(no-fixed-sleep)",
      "landmines(no-explicit-return-types)",
      "typescript(no-floating-promises)",
      "landmines(padding-between-statements)",
    ])
  );

  expect(valid.status, valid.stdout + valid.stderr).toBe(0);
});
