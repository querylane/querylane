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

const memoizationCases = [
  [
    "named",
    'import {useMemo as cached} from "react"; export const value = cached(() => 1, []);',
    1,
  ],
  [
    "namespace",
    'import * as R from "react"; export const value = R.useMemo(() => 1, []);',
    1,
  ],
  [
    "default",
    'import R from "react"; export const value = R.memo(() => null);',
    1,
  ],
  [
    "alias",
    'import R from "react"; const Alias = R; export const value = Alias["useCallback"](() => 1, []);',
    1,
  ],
  [
    "destructure",
    'import R from "react"; const {memo:cached} = R; export const value = cached(() => null);',
    1,
  ],
  [
    "dynamic",
    'const R = await import("react"); export const value = R.memo(() => null);',
    1,
  ],
  [
    "computed-dynamic",
    'import R from "react"; const key = "useMemo"; export const value = R[key](() => 1, []);',
    1,
  ],
  [
    "computed-destructure",
    'import R from "react"; const key = "memo"; const {[key]: cached} = R; export const value = cached(() => null);',
    1,
  ],
  [
    "normal",
    'import R from "react"; export const value = R.createContext(null);',
    0,
  ],
  [
    "shadow",
    'import R from "react"; export function value(R: {memo:() => number}) {return R.memo();}',
    0,
  ],
  [
    "type",
    'import type {memo} from "react"; export type Wrapped = typeof memo;',
    0,
  ],
] as const;

const fixtureAssertions = [
  [
    "eager",
    'import { expect } from "./browser.test-utils"; expect(await input.isChecked()).not.toBe(true);',
    "web-first-fixture-assertions",
  ],
  [
    "soft-alias",
    'import { expect as check } from "./browser.test-utils.js"; check.soft(await input.isEnabled()).toBeTruthy();',
    "web-first-fixture-assertions",
  ],
  [
    "namespace",
    'import * as ui from "../journeys/browser.test-utils"; ui.expect(await input.isEditable()).toBe(false);',
    "web-first-fixture-assertions",
  ],
  [
    "shadowed",
    'import { expect } from "./browser.test-utils"; async function run(expect) {expect(await input.isChecked()).toBe(true);}',
    null,
  ],
  [
    "branch",
    'import { expect } from "./browser.test-utils"; if (await input.isVisible()) {await expect.poll(() => input.isDisabled()).toBe(false);}',
    null,
  ],
  [
    "unrelated",
    'import { expect } from "./other/browser.test-utils"; expect(await input.isHidden()).toBe(true);',
    null,
  ],
] as const;

const cases = [
  ...fixtureAssertions.map(([name, source, rule]) => ({
    file: `e2e/journeys/${name}.e2e.test.ts`,
    source,
    rule,
  })),
  ...memoizationCases.map(([name, source, expected]) => ({
    file: `src/${name}.tsx`,
    source,
    rule: expected === 1 ? "no-manual-memoization" : null,
  })),
  {
    file: "src/lib/alias.unit.test.ts",
    source:
      'import {rs as alternate} from "@rstest/core"; alternate.mock("./utils", () => ({}));',
    rule: "no-rstest-doubles",
  },
  {
    file: "src/lib/namespace.integration.test.ts",
    source:
      'import * as runner from "@rstest/core"; runner.rs.spyOn(console, "warn");',
    rule: "no-rstest-doubles",
  },
  {
    file: "e2e/journeys/retry.e2e.test.ts",
    source:
      'import { test } from "playwright/test"; test.describe.configure({ retries: 1 });',
    rule: "no-runner-overrides",
  },
  {
    file: "e2e/docs/timeout.e2e.test.ts",
    source: 'import { test } from "playwright/test"; test.setTimeout(60000);',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/retry.unit.test.ts",
    source:
      'import {test as scenario} from "@rstest/core"; scenario("first attempt", {retry: 1}, () => { throw new Error(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/alias-skip.unit.test.ts",
    source:
      'import {test} from "@rstest/core"; const scenario = test; scenario.skip("lost", () => { throw new Error(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/context-skip.unit.test.ts",
    source:
      'import {expect, test} from "@rstest/core"; test("lost", (ctx) => { expect(1).toBe(1); ctx.skip(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/for-skip.unit.test.ts",
    source:
      'import {test} from "@rstest/core"; test.for([1])("lost", (value, ctx) => { ctx.skip(); ctx.expect(value).toBe(1); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/for-alias.unit.test.ts",
    source:
      'import {it as scenario} from "@rstest/core"; const run = scenario.for([1]); run("lost", (value, { skip: omit }) => omit());',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/for-template.unit.test.ts",
    source: `import {test} from "@rstest/core"; test.for\`value\\n\${1}\`("lost", (row, ctx) => ctx.skip());`,
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/each-data.unit.test.ts",
    source:
      'import {test, expect} from "@rstest/core"; test.each([[1, {skip:true}]])("data", (value, item) => expect(item.skip).toBe(true));',
    rule: null,
  },
  {
    file: "src/lib/skip-binding.unit.test.ts",
    source:
      'import {expect, test} from "@rstest/core"; test("lost", ({skip: omit}) => { expect(1).toBe(1); omit(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "e2e/journeys/info.e2e.test.ts",
    source:
      'import {test} from "./browser.test-utils"; test("broken", async ({page}, info) => { info.fail(); await page.reload(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/locals.unit.test.ts",
    source:
      'import {test as scenario} from "@rstest/core"; scenario("ok", (ctx) => ctx.expect(1).toBe(1)); export const next = (ctx) => ctx.skip();',
    rule: null,
  },
  {
    file: "src/lib/conditional.unit.test.ts",
    source:
      'import {it as scenario} from "@rstest/core"; scenario.skipIf(true)("lost", () => { throw new Error(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/expected-failure.unit.test.ts",
    source:
      'import {test} from "@rstest/core"; test.fails("broken", () => { throw new Error(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "src/lib/timeout.unit.test.ts",
    source:
      'import {test} from "@rstest/core"; test.each([1])("slow", () => {}, 60000);',
    rule: "no-runner-overrides",
  },
  {
    file: "e2e/journeys/expected-failure.e2e.test.ts",
    source:
      'import {test} from "./browser.test-utils"; test("broken", () => { test.fail(); throw new Error(); });',
    rule: "no-runner-overrides",
  },
  {
    file: "e2e/journeys/lost.e2e.ts",
    source:
      'import {test} from "./browser.test-utils"; test("lost", () => { throw new Error(); });',
    rule: "test-boundaries",
  },
  {
    file: "src/lib/unrouted.ts",
    source:
      'import {it as scenario} from "@rstest/core"; scenario("lost", () => { throw new Error(); });',
    rule: "test-boundaries",
  },
  {
    file: "src/orphan.test.ts",
    source:
      'import {test} from "@rstest/core"; test("lost", () => { throw new Error(); });',
    rule: "test-boundaries",
  },
  {
    file: "quality/testing/lost.browser.test.tsx",
    source: "export const title = 1;",
    rule: "test-boundaries",
  },
  {
    file: "src/feature.ts",
    source: 'export {render} from "@/test/render-ui.test-utils";',
    rule: "test-boundaries",
  },
  {
    file: "src/feature.browser.test.tsx",
    source:
      'import {expect, test} from "@rstest/core"; import {render} from "@/test/render-ui.test-utils"; test("render", () => expect(render).toBeDefined());',
    rule: null,
  },
  {
    file: "quality/testing/check.unit.test.ts",
    source:
      'import { spawnSync } from "node:child_process"; spawnSync("bun", [], {timeout: 5000});',
    rule: null,
  },
  {
    file: "e2e/visual/overview.e2e.test.ts",
    source:
      'import {test} from "playwright/test"; test.use({colorScheme: "dark"});',
    rule: null,
  },
].map(({ file, source, rule }) => ({
  file,
  source,
  expected: rule === null ? [] : [`querylane(${rule})`],
}));

const findings = new Map<string, string[]>();

beforeAll(() => {
  const root = realpathSync(
    mkdtempSync(nodePath.join(tmpdir(), "querylane-lint-"))
  );

  try {
    symlinkSync(
      nodePath.join(frontend, "node_modules"),
      nodePath.join(root, "node_modules"),
      "dir"
    );

    for (const { file, source } of cases) {
      const path = nodePath.join(root, file);

      mkdirSync(nodePath.dirname(path), { recursive: true });

      writeFileSync(path, source);
    }

    const result = spawnSync(
      nodePath.join(frontend, "node_modules/.bin/oxlint"),
      [
        "--config",
        nodePath.join(frontend, "oxlint.config.ts"),
        "--disable-nested-config",
        "--format",
        "json",
        ...cases.map(({ file }) => file),
      ],
      { cwd: root, encoding: "utf-8" }
    );

    expect(result.status, result.stdout + result.stderr).toBe(1);

    const report = z
      .object({
        diagnostics: z.array(
          z.object({ code: z.string(), filename: z.string() })
        ),
        number_of_files: z.number(),
      })
      .parse(JSON.parse(result.stdout));

    expect(report.number_of_files).toBe(cases.length);

    for (const { code, filename } of report.diagnostics) {
      if (!code.startsWith("querylane(")) {
        continue;
      }

      const file = nodePath.relative(root, nodePath.resolve(root, filename));

      findings.set(file, [...(findings.get(file) ?? []), code]);
    }
  } finally {
    rmSync(root, { recursive: true });
  }
});

test.each(cases)("querylane policy: $file", ({ file, expected }) => {
  expect(findings.get(file) ?? []).toEqual(expected);
});
