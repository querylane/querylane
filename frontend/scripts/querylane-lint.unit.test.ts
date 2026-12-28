import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { beforeAll, expect, test } from "@rstest/core";
import { z } from "zod";

const frontend = resolve(import.meta.dirname, "..");
const fixture = JSON.stringify(join(frontend, "e2e/tests/base"));
const memoRule = "querylane(no-manual-memoization)";
const retryRule = "querylane(web-first-fixture-assertions)";
const cases = [
  [
    "named",
    'import {useMemo as cached} from "react"; export const value = cached(() => 1, []);',
    memoRule,
  ],
  [
    "namespace",
    'import * as R from "react"; export const value = R.useMemo(() => 1, []);',
    memoRule,
  ],
  [
    "default",
    'import R from "react"; export const value = R.memo(() => null);',
    memoRule,
  ],
  [
    "alias",
    'import R from "react"; const Alias = R; export const value = Alias["useCallback"](() => 1, []);',
    memoRule,
  ],
  [
    "destructure",
    'import R from "react"; const {memo:cached} = R; export const value = cached(() => null);',
    memoRule,
  ],
  [
    "dynamic",
    'const R = await import("react"); export const value = R.memo(() => null);',
    memoRule,
  ],
  [
    "computed-dynamic",
    'import R from "react"; const key = "useMemo"; export const value = R[key](() => 1, []);',
    memoRule,
  ],
  [
    "computed-destructure",
    'import R from "react"; const key = "memo"; const {[key]: cached} = R; export const value = cached(() => null);',
    memoRule,
  ],
  [
    "normal",
    'import R from "react"; export const value = R.createContext(null);',
    null,
  ],
  [
    "shadow",
    'import R from "react"; export function value(R: {memo:() => number}) {return R.memo();}',
    null,
  ],
  [
    "type",
    'import type {memo} from "react"; export type Wrapped = typeof memo;',
    null,
  ],
  [
    "mock",
    'import * as actual from "react" with {rstest:"importActual"}; export const value = {...actual};',
    null,
  ],
  [
    "locator-state",
    `import { expect } from ${fixture}; expect(await input.isChecked()).not.toBe(true);`,
    retryRule,
  ],
  [
    "soft-alias",
    `import { expect as check } from ${fixture}; check.soft(await input.isEnabled()).toBeTruthy();`,
    retryRule,
  ],
  [
    "fixture-namespace",
    `import * as ui from ${fixture}; ui.expect(await input.isEditable()).toBe(false);`,
    retryRule,
  ],
  [
    "fixture-shadow",
    `import { expect } from ${fixture}; async function run(expect) {expect(await input.isChecked()).toBe(true);}`,
    null,
  ],
  [
    "branch-and-poll",
    `import { expect } from ${fixture}; if (await input.isVisible()) {await expect.poll(() => input.isDisabled()).toBe(false);}`,
    null,
  ],
  [
    "different-base",
    'import { expect } from "./base"; expect(await input.isHidden()).toBe(true);',
    null,
  ],
] as const;

// Share one real CLI run, but check the precise diagnostics for every file.
const diagnostic = z.object({ code: z.string(), filename: z.string() });
const diagnostics: z.infer<typeof diagnostic>[] = [];

beforeAll(() => {
  const root = mkdtempSync(join(tmpdir(), "querylane-lint-policy-"));
  try {
    const config = join(root, "oxlint.json");
    writeFileSync(
      config,
      JSON.stringify({
        plugins: [],
        categories: {
          correctness: "off",
          suspicious: "off",
          perf: "off",
          style: "off",
          pedantic: "off",
          restriction: "off",
          nursery: "off",
        },
        jsPlugins: [
          {
            name: "querylane",
            specifier: join(frontend, "scripts/querylane-lint.config.ts"),
          },
        ],
        rules: {
          "querylane/no-manual-memoization": "error",
          "querylane/web-first-fixture-assertions": "error",
        },
      })
    );
    const files = cases.map(([name, source]) => {
      const file = join(root, `${name}.tsx`);
      writeFileSync(file, source);
      return file;
    });
    const result = spawnSync(
      join(frontend, "node_modules/.bin/oxlint"),
      ["--config", config, "--format", "json", ...files],
      { cwd: frontend, encoding: "utf8" }
    );
    expect(result.status, result.stdout + result.stderr).toBe(1);
    const report = z
      .object({ number_of_files: z.number(), diagnostics: z.array(diagnostic) })
      .parse(JSON.parse(result.stdout));
    expect(report.number_of_files).toBe(files.length);
    diagnostics.push(...report.diagnostics);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test.each(cases)(
  "checks Querylane lint policy: %s",
  (name, _source, expected) => {
    const codes = diagnostics
      .filter(({ filename }) => basename(filename) === `${name}.tsx`)
      .map(({ code }) => code);
    expect(codes).toEqual(expected === null ? [] : [expected]);
  }
);
