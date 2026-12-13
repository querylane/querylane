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
import { join, resolve } from "node:path";
import { beforeAll, expect, test } from "@rstest/core";
import { z } from "zod";

const frontend = resolve(import.meta.dirname, "../..");

const diagnosticSchema = z.object({
  diagnostics: z.array(z.object({ code: z.string() })),
});

function probeRules() {
  const directory = realpathSync(
    mkdtempSync(join(tmpdir(), "querylane-rule-contracts-"))
  );

  function lint(name: string, source: string) {
    const file = join(directory, "src", name);

    writeFileSync(file, source);

    writeFileSync(
      join(directory, "tsconfig.json"),
      JSON.stringify({
        extends: join(frontend, "tsconfig.json"),
        files: [file],
        include: [],
        references: [],
      })
    );

    return spawnSync(
      join(frontend, "node_modules/.bin/oxlint"),
      [
        "--config",
        join(frontend, "oxlint.config.ts"),
        "--type-aware",
        "--deny-warnings",
        "--disable-nested-config",
        "--format",
        "json",
        file,
      ],
      { cwd: directory, encoding: "utf8" }
    );
  }

  try {
    mkdirSync(join(directory, "src"));

    symlinkSync(
      join(frontend, "node_modules"),
      join(directory, "node_modules"),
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
      `export async function run(ready: Promise<void>) {
  await ready;

  return 1;
}`
    );

    return { invalid, valid };
  } finally {
    rmSync(directory, { recursive: true });
  }
}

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
