import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { z } from "zod";

const root = resolve(import.meta.dirname, "..");
const playwrightImports = 'import { expect, test } from "playwright/test";\n';
const compilers = ["tsrs", "tsc"];
const DEBUGGER_RULE_PATTERN = /noDebugger|no-debugger/u;
const NODE_VERSION_PATTERN =
  /^ {2}NODE_VERSION: &node_version (?<version>\S+)$/mu;

test("development and CI use Node 26 LTS with the same advertised minimum", () => {
  const version = readFileSync(join(root, "../.node-version"), "utf8").trim();
  expect(version).toBe("26.13.0");

  const manifest = z
    .object({ engines: z.object({ node: z.string() }) })
    .parse(JSON.parse(readFileSync(join(root, "package.json"), "utf8")));
  expect(manifest.engines.node).toBe(`>=${version}`);

  for (const workflow of ["frontend-ci.yml", "release.yml"]) {
    const source = readFileSync(
      join(root, "../.github/workflows", workflow),
      "utf8"
    );
    expect(NODE_VERSION_PATTERN.exec(source)?.groups?.["version"]).toBe(
      version
    );
  }
});

function lintBiome(file: string) {
  return spawnSync(
    join(root, "node_modules/.bin/biome"),
    ["lint", "--error-on-warnings", file],
    {
      cwd: root,
      encoding: "utf8",
    }
  );
}

test("default imports require a default export", () => {
  const directory = mkdtempSync(join(root, "scripts/quality-probe-"));
  const file = join(directory, "consumer.ts");
  const lint = () => lintBiome(file);
  try {
    writeFileSync(
      join(directory, "source.ts"),
      'export function read() { return "ready"; }\n'
    );
    writeFileSync(
      file,
      'import read from "./source"; export const value = read();\n'
    );
    const invalid = lint();
    expect(invalid.status).toBe(1);
    expect(invalid.stdout + invalid.stderr).toContain(
      "noUnresolvedDefaultImport"
    );
    writeFileSync(
      file,
      'import { read } from "./source"; export const value = read();\n'
    );
    const valid = lint();
    expect(valid.status, valid.stdout + valid.stderr).toBe(0);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("wildcard type re-exports require named exports while allowing global augmentations", () => {
  const directory = mkdtempSync(join(root, "scripts/quality-probe-"));
  const file = join(directory, "consumer.ts");
  const lint = () => lintBiome(file);
  try {
    writeFileSync(join(directory, "only-default.ts"), "export default 42;\n");
    writeFileSync(
      join(directory, "named-types.ts"),
      "export type Label = string;\n"
    );
    writeFileSync(
      join(directory, "global-augmentation.d.ts"),
      "declare global {\n  interface QuerylaneProbeWindow {\n    ready?: boolean;\n  }\n}\nexport {};\n"
    );
    writeFileSync(file, 'export type * from "./only-default";\n');
    const invalid = lint();
    expect(invalid.status).toBe(1);
    expect(invalid.stdout + invalid.stderr).toContain("noUselessReExportAll");
    writeFileSync(
      file,
      'export type * from "./named-types";\nexport type * from "./global-augmentation";\n'
    );
    const valid = lint();
    expect(valid.status, valid.stdout + valid.stderr).toBe(0);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("rejects oversized authored files instead of passing a skipped scan", () => {
  const directory = mkdtempSync(join(root, "scripts/quality-probe-"));
  const file = join(directory, "oversized.ts");
  try {
    writeFileSync(join(directory, "valid.ts"), "export const ready = true;\n");
    writeFileSync(file, `//${" ".repeat(1_048_576)}\n`);
    const result = spawnSync(
      join(root, "node_modules/.bin/biome"),
      ["lint", "--error-on-warnings", directory],
      {
        cwd: root,
        encoding: "utf8",
      }
    );
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).toContain(
      "exceeds the configured maximum"
    );
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("safe fixes preserve Unicode matching and repeated getter reads", () => {
  const directory = mkdtempSync(join(root, "scripts/quality-probe-"));
  const file = join(directory, "safe-fix.ts");
  const source =
    'export const matches = /k/i.test("K");\nexport const plain = /ready/.test("ready");\n' +
    "export function read(fallback: boolean, status: { readonly ready: boolean }) { return fallback || status.ready || status.ready; }\n";
  try {
    writeFileSync(file, source);
    const result = spawnSync(
      join(root, "node_modules/.bin/biome"),
      ["lint", "--write", "--error-on-warnings", file],
      { cwd: root, encoding: "utf8" }
    );
    const output = result.stdout + result.stderr;
    expect(result.status, output).toBe(1);
    expect(output).toContain("lint/style/useUnicodeRegex");
    expect(output).toContain("lint/nursery/noDuplicateLogicalOperands");
    expect(output).toContain("Unsafe fix");
    expect(readFileSync(file, "utf8")).toBe(source);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

const probeManifest = {
  name: "quality-probe",
  private: true,
  packageManager: "bun@1.4.4",
  scripts: {
    lint: "biome check .",
    "lint:fix": "biome check --write .",
    "quality:gate":
      "bun run lint && bun run type:check && bun run build && bun run test",
    "type:check": "tsc --noEmit",
    build: "rsbuild build",
    test: "rstest",
  },
};
const supportedManifest = { ...probeManifest, engines: { node: ">=26.13.0" } };

const biomeProbes = [
  {
    name: "forwarded state setters run from events, not render synchronization",
    rule: "useReactCompiler",
    suffix: "tsx",
    invalid:
      'import { useEffect } from "react";\nexport function Panel({ open, setOpen }: { open: boolean; setOpen: (value: boolean) => void }) { useEffect(function mirror() { setOpen(open); }, [open, setOpen]); return null; }\n',
    valid:
      'import { useEffect } from "react";\nexport function Panel({ setOpen }: { setOpen: (value: boolean) => void }) { useEffect(function listen() { function close() { setOpen(false); } window.addEventListener("blur", close); return () => { window.removeEventListener("blur", close); }; }, [setOpen]); return null; }\n',
  },
  {
    name: "adjacent duplicate checks inside a longer condition",
    rule: "noDuplicateLogicalOperands",
    suffix: "ts",
    invalid:
      "export function canEdit(admin: boolean, owner: boolean) { return admin || owner || owner; }\n",
    valid:
      "export function canEdit(admin: boolean, owner: boolean) { return admin || owner; }\n",
  },
  {
    name: "work deferred until after an early return",
    rule: "noDeclarationsBeforeEarlyExit",
    suffix: "ts",
    invalid:
      'export function label(ready: boolean, format: () => string) { const name = format(); if (!ready) { return "pending"; } return name; }\n',
    valid:
      'export function label(ready: boolean, format: () => string) { if (!ready) { return "pending"; } return format(); }\n',
  },
  {
    name: "at most four nested argument calls",
    rule: "noExcessiveNestedCalls",
    suffix: "ts",
    invalid:
      "export function render(f: (s: string) => string, s: string) { return f(f(f(f(f(s))))); }\n",
    valid:
      "export function render(f: (s: string) => string, s: string) { return f(f(f(f(s)))); }\n",
  },
  {
    name: "explicit non-navigating form submission",
    rule: "useFormMethod",
    suffix: "tsx",
    invalid: "export const editor = <form />;\n",
    valid: 'export const editor = <form method="dialog" />;\n',
  },
  {
    name: "scalable SVG coordinates",
    rule: "useSvgViewBox",
    suffix: "tsx",
    invalid: 'export const icon = <svg aria-hidden="true" width="24" />;\n',
    valid:
      'export const icon = <svg aria-hidden="true" viewBox="0 0 24 24" width="24" />;\n',
  },
  {
    name: "conditional spreads keep an array fallback",
    rule: "noMisusedSpread",
    suffix: "ts",
    invalid:
      'export function items(ready: boolean) { return [...(ready ? ["ready"] : "")]; }\n',
    valid:
      'export function items(ready: boolean) { return [...(ready ? ["ready"] : [])]; }\n',
  },
  {
    name: "recognized package operating systems",
    rule: "usePackageJsonValidOs",
    suffix: "json",
    invalid: JSON.stringify({ ...supportedManifest, os: ["win64"] }),
    valid: JSON.stringify({ ...supportedManifest, os: ["win32", "linux"] }),
  },
  {
    name: "declared CSS descriptors",
    rule: "noUnknownAtRuleDescriptor",
    suffix: "css",
    invalid: '@font-face { font-famly: "Example"; src: local("Arial"); }\n',
    valid: '@font-face { font-family: "Example"; src: local("Arial"); }\n',
  },
  {
    name: "case-insensitive exponent markers",
    rule: "useRegexIgnoreCase",
    suffix: "ts",
    invalid: "export const pattern = /[eE]/u;\n",
    valid: "export const pattern = /e/iu;\n",
  },
  {
    name: "explicit Playwright API imports",
    rule: "noUndeclaredVariables",
    suffix: "spec.ts",
    invalid:
      'import { test } from "playwright/test"; test("starts ready", () => { expect("ready").toBe("ready"); });\n',
    valid: `${playwrightImports}test("starts ready", () => { expect("ready").toBe("ready"); });\n`,
  },
  {
    name: "onboarding credential autofill tokens",
    rule: "useValidAutocomplete",
    suffix: "tsx",
    invalid:
      'import { LabeledInput } from "@/components/onboarding-wizard/shared/labeled-input"; export const field = <LabeledInput autoComplete="usrname" label="Username" />;\n',
    valid:
      'import { LabeledInput } from "@/components/onboarding-wizard/shared/labeled-input"; export const field = <LabeledInput autoComplete="username" label="Username" />;\n',
  },
  {
    name: "collection lookup APIs",
    rule: "noCollectionBracketAccess",
    suffix: "ts",
    invalid:
      'const labels = new Map([["ready", "yes"]]); export const label = labels["ready"];\n',
    valid:
      'const labels = new Map([["ready", "yes"]]); export const label = labels.get("ready");\n',
  },
  {
    name: "distinct conditional branches",
    rule: "noDuplicateIfBranches",
    suffix: "ts",
    invalid:
      'export function label(ready: boolean) { if (ready) { return "ready"; } else { return "ready"; } }\n',
    valid:
      'export function label(ready: boolean) { return ready ? "ready" : "waiting"; }\n',
  },
  {
    name: "direct equality predicates",
    rule: "noNegatedComparison",
    suffix: "ts",
    invalid:
      "export function shouldWait(ready: boolean | undefined) { return !(ready === true); }\n",
    valid:
      "export function shouldWait(ready: boolean | undefined) { return ready !== true; }\n",
  },
  {
    name: "canonical Tailwind important suffix",
    rule: "noTailwindLegacyImportant",
    suffix: "tsx",
    invalid: 'export const label = <span className="sm:!w-full">Name</span>;\n',
    valid: 'export const label = <span className="sm:w-full!">Name</span>;\n',
  },
  {
    name: "stable TanStack Query hook dependencies",
    rule: "noTanstackQueryUnstableDeps",
    suffix: "ts",
    invalid:
      'import { useMutation } from "@tanstack/react-query"; import { useEffect } from "react"; export function useTrackMutation(report: (pending: boolean) => void) { const mutation = useMutation({ mutationFn: () => Promise.resolve("ready") }); useEffect(function track() { report(mutation.isPending); }, [mutation, report]); }\n',
    valid:
      'import { useMutation } from "@tanstack/react-query"; import { useEffect } from "react"; export function useTrackMutation(report: (pending: boolean) => void) { const { isPending } = useMutation({ mutationFn: () => Promise.resolve("ready") }); useEffect(function track() { report(isPending); }, [isPending, report]); }\n',
  },
  {
    name: "direct initialization",
    rule: "noImmediateMutation",
    suffix: "ts",
    invalid:
      'export function statuses() { const values = ["ready"]; values.push("waiting"); return values; }\n',
    valid: 'export function statuses() { return ["ready", "waiting"]; }\n',
  },
  {
    name: "early guards for multi-statement loops",
    rule: "useEarlyContinue",
    suffix: "ts",
    invalid:
      "export function sum(values: readonly number[]) { let total = 0; let count = 0; for (const value of values) { if (value > 0) { total += value; count += 1; } } return { count, total }; }\n",
    valid:
      "export function sum(values: readonly number[]) { let total = 0; let count = 0; for (const value of values) { if (!(value > 0)) { continue; } total += value; count += 1; } return { count, total }; }\n",
  },
  {
    name: "explicit Rstest API imports",
    rule: "noUndeclaredVariables",
    suffix: "unit.test.ts",
    invalid:
      'import { test } from "@rstest/core"; test("starts ready", () => { expect("ready").toBe("ready"); });\n',
    valid:
      'import { expect, test } from "@rstest/core"; test("starts ready", () => { expect("ready").toBe("ready"); });\n',
  },
  {
    name: "exact mock call counts",
    rule: "noExpectToHaveBeenCalledOnce",
    suffix: "unit.test.ts",
    invalid:
      'import { expect, rs, test } from "@rstest/core"; test("invokes the action once", () => { const action = rs.fn(); action(); expect(action).toHaveBeenCalledOnce(); });\n',
    valid:
      'import { expect, rs, test } from "@rstest/core"; test("invokes the action once", () => { const action = rs.fn(); action(); expect(action).toHaveBeenCalledTimes(1); });\n',
  },
  {
    name: "mock call occurrence without pinning arguments",
    rule: "useExpectToHaveBeenCalled",
    suffix: "unit.test.ts",
    invalid:
      'import { expect, rs, test } from "@rstest/core"; test("invokes the action", () => { const action = rs.fn(); action(); expect(action).not.toHaveBeenCalledTimes(0); });\n',
    valid:
      'import { expect, rs, test } from "@rstest/core"; test("invokes the action", () => { const action = rs.fn(); action(); expect(action).toHaveBeenCalled(); });\n',
  },
  {
    name: "complete Tailwind utility choices",
    rule: "useTailwindStaticClassStrings",
    suffix: "tsx",
    invalid: `export function Tone({ active }: { active: boolean }) { return <span className={\`bg-\${active ? "primary" : "muted"}\`}>Live</span>; }\n`,
    valid:
      'export function Tone({ active }: { active: boolean }) { return <span className={active ? "bg-primary" : "bg-muted"}>Live</span>; }\n',
  },
  {
    name: "one Tailwind wrapping utility per variant",
    rule: "noTailwindConflictingClasses",
    suffix: "tsx",
    invalid:
      'export const label = <span className="[overflow-wrap:anywhere] wrap-break-word">Name</span>;\n',
    valid:
      'export const label = <span className="wrap-break-word sm:wrap-anywhere">Name</span>;\n',
  },
  {
    name: "canonical Tailwind wrapping utilities",
    rule: "noTailwindLegacyUtilities",
    suffix: "tsx",
    invalid:
      'export const label = <span className="sm:break-words">Name</span>;\n',
    valid:
      'export const label = <span className="sm:wrap-break-word">Name</span>;\n',
  },
  {
    name: "explicit YAML keys",
    rule: "noYamlEmptyMapKeys",
    suffix: "yaml",
    invalid: ": value\n",
    valid: "connection: value\n",
  },
  {
    name: "explicit YAML values",
    rule: "noYamlEmptyMapValues",
    suffix: "yaml",
    invalid: "connection:\n",
    valid: "connection: null\n",
  },
  {
    name: "explicit YAML sequence entries",
    rule: "noYamlEmptySequenceEntries",
    suffix: "yaml",
    invalid: "targets:\n  -\n",
    valid: 'targets:\n  - ""\n',
  },
  {
    name: "void test callbacks",
    rule: "noReturnInTest",
    suffix: "unit.test.ts",
    invalid:
      'import { expect, test } from "@rstest/core"; test("returns a value", () => { expect(1).toBe(1); return 1; });\n',
    valid:
      'import { expect, test } from "@rstest/core"; test("stays void", () => { expect(1).toBe(1); });\n',
  },
  {
    name: "length matchers in test assertions",
    rule: "useExpectToHaveLength",
    suffix: "unit.test.ts",
    invalid:
      'import { expect, test } from "@rstest/core"; test("checks count", () => { const items = ["a", "b"]; expect(items.length).toBe(2); });\n',
    valid:
      'import { expect, test } from "@rstest/core"; test("checks count", () => { const items = ["a", "b"]; expect(items).toHaveLength(2); });\n',
  },
  {
    name: "top-level CommonJS requires",
    rule: "useTopLevelRequire",
    suffix: "cjs",
    invalid:
      '"use strict";\nfunction load() { const path = require("node:path"); return path.sep; }\nmodule.exports = { load };\n',
    valid:
      '"use strict";\nconst path = require("node:path");\nfunction load() { return path.sep; }\nmodule.exports = { load };\n',
  },
  {
    name: "typed member access",
    rule: "noUnsafeMemberAccess",
    suffix: "unit.test.ts",
    invalid: "export function read(value: any) { return value.name; }\n",
    valid:
      "export function read(value: { name: string }) { return value.name; }\n",
  },
  {
    name: "awaited promise results",
    rule: "useAwaitInsteadOfThen",
    suffix: "unit.test.ts",
    invalid:
      "export function read(task: Promise<string>) { return task.then((value) => value.trim()); }\n",
    valid:
      "export async function read(task: Promise<string>) { const value = await task; return value.trim(); }\n",
  },
  {
    name: "constructor type argument placement",
    rule: "useConsistentGenericConstructors",
    suffix: "unit.test.ts",
    invalid: "export const names: Set<string> = new Set();\n",
    valid: "export const names = new Set<string>();\n",
  },
  {
    name: "promise executor names",
    rule: "usePromiseParamNames",
    suffix: "unit.test.ts",
    invalid:
      "export const task = new Promise<number>((done) => { done(1); });\n",
    valid:
      "export const task = new Promise<number>((resolve) => { resolve(1); });\n",
  },
  {
    name: "repeated set membership",
    rule: "useSetHas",
    suffix: "unit.test.ts",
    invalid:
      'const names = ["red", "blue", "green"];\nexport function known(name: string) { return names.includes(name); }\n',
    valid:
      'const names = new Set(["red", "blue", "green"]);\nexport function known(name: string) { return names.has(name); }\n',
  },
  {
    name: "explicit buffer creation",
    rule: "noBufferConstructor",
    suffix: "unit.test.ts",
    invalid:
      'import { Buffer } from "node:buffer";\nexport const bytes = new Buffer("abc");\n',
    valid:
      'import { Buffer } from "node:buffer";\nexport const bytes = Buffer.from("abc");\n',
  },
  {
    name: "set operations without redundant copies",
    rule: "noUselessSetConstruction",
    suffix: "unit.test.ts",
    invalid:
      "const left = new Set([1]);\nconst right = new Set([2]);\nexport const joined = left.union(new Set(right));\n",
    valid:
      "const left = new Set([1]);\nconst right = new Set([2]);\nexport const joined = left.union(right);\nexport const defensiveCopy = new Set(right);\n",
  },
  {
    name: "dense array removal",
    rule: "noArrayDelete",
    suffix: "unit.test.ts",
    invalid:
      "export function remove() { const items = [1, 2]; delete items[0]; return items; }\n",
    valid:
      "export function remove() { const items = [1, 2]; items.shift(); return items; }\n",
  },
  {
    name: "event target across suspension",
    rule: "noLateCurrentTargetAccess",
    suffix: "unit.test.ts",
    invalid:
      'export function listen(onTarget: (target: EventTarget | null) => void, work: () => Promise<void>) { document.addEventListener("click", async (event) => { await work(); onTarget(event.currentTarget); }); }\n',
    valid:
      'export function listen(onTarget: (target: EventTarget | null) => void, work: () => Promise<void>) { document.addEventListener("click", async (event) => { const target = event.currentTarget; await work(); onTarget(target); }); }\n',
  },
  {
    name: "spreading resolved values",
    rule: "noMisusedSpread",
    suffix: "unit.test.ts",
    invalid: "export const result = { ...Promise.resolve({ id: 1 }) };\n",
    valid:
      'export async function read(input: Promise<{ id: number }>) { return { ...(await input), status: "ready" }; }\n',
  },
  {
    name: "named iterable selection",
    rule: "noUnreadableForOfExpression",
    suffix: "unit.test.ts",
    invalid:
      "export function count(values: readonly string[] | undefined) { let total = 0; for (const value of values ?? []) { total += value.length; } return total; }\n",
    valid:
      "export function count(values: readonly string[] | undefined) { const items = values ?? []; let total = 0; for (const value of items) { total += value.length; } return total; }\n",
  },
  {
    name: "synchronous promise finalizers",
    rule: "noAsyncPromiseFinally",
    suffix: "unit.test.ts",
    invalid:
      "export function finish(promise: Promise<void>, cleanup: () => Promise<void>) { return promise.finally(async () => { await cleanup(); }); }\n",
    valid:
      "export async function finish(promise: Promise<void>, cleanup: () => void) { try { await promise; } finally { cleanup(); } }\n",
  },
  {
    name: "unique type constituents",
    rule: "noDuplicateTypeConstituents",
    suffix: "unit.test.ts",
    invalid: "export type Value = string | number | string;\n",
    valid: "export type Value = string | number;\n",
  },
  {
    name: "bounded selector complexity",
    rule: "noExcessiveSelectorComplexity",
    suffix: "css",
    invalid: "#main #sidebar { color: inherit; }\n",
    valid: "#main .sidebar { color: inherit; }\n",
  },
  {
    name: "body-compatible fetch methods",
    rule: "noInvalidFetchOptions",
    suffix: "unit.test.ts",
    invalid:
      'export function send() { return fetch("/", { method: "GET", body: "payload" }); }\n',
    valid:
      'export function send() { return fetch("/", { method: "POST", body: "payload" }); }\n',
  },
  {
    name: "unambiguous array construction",
    rule: "noNewArray",
    suffix: "unit.test.ts",
    invalid:
      "export function allocate(length: number) { return new Array(length); }\n",
    valid:
      "export function allocate(length: number) { return Array.from({ length }); }\n",
  },
  {
    name: "effective type constituents",
    rule: "noRedundantTypeConstituents",
    suffix: "unit.test.ts",
    invalid: 'export type Value = string | "ready";\n',
    valid: 'export type Value = "ready" | "waiting";\n',
  },
  {
    name: "direct object spreads",
    rule: "noUselessFallbackInSpread",
    suffix: "unit.test.ts",
    invalid:
      "export function copy(value: { name: string } | undefined) { return { ...(value ?? {}) }; }\n",
    valid:
      "export function copy(value: { name: string } | undefined) { return { ...value }; }\n",
  },
  {
    name: "effective iterable spreads",
    rule: "noUselessSpread",
    suffix: "unit.test.ts",
    invalid:
      "export function unique(values: readonly string[]) { return new Set([...values]); }\n",
    valid:
      "export function unique(values: readonly string[]) { return new Set(values); }\n",
  },
  {
    name: "descriptive caught errors",
    rule: "useCatchErrorName",
    suffix: "unit.test.ts",
    invalid:
      "export async function recover(promise: Promise<string>) { try { return await promise; } catch (err) { return String(err); } }\n",
    valid:
      "export async function recover(promise: Promise<string>) { try { return await promise; } catch (error) { return String(error); } }\n",
  },
  {
    name: "numeric font weights",
    rule: "useConsistentFontWeightNotation",
    suffix: "css",
    invalid: "a { font-weight: bold; }\n",
    valid: "a { font-weight: 700; }\n",
  },
  {
    name: "consistent tuple labels",
    rule: "useConsistentTupleLabels",
    suffix: "unit.test.ts",
    invalid: "export type Point = [x: number, number];\n",
    valid: "export type Point = [x: number, y: number];\n",
  },
  {
    name: "global match-all patterns",
    rule: "useGlobalRegexInMatchAll",
    suffix: "unit.test.ts",
    invalid:
      "const pattern = /item/u; export function matches(value: string) { return value.matchAll(pattern); }\n",
    valid:
      "const pattern = /item/gu; export function matches(value: string) { return value.matchAll(pattern); }\n",
  },
  {
    name: "global replace-all patterns",
    rule: "useGlobalRegexInReplaceAll",
    suffix: "unit.test.ts",
    invalid:
      'const pattern = /item/u; export function replace(value: string) { return value.replaceAll(pattern, "value"); }\n',
    valid:
      'const pattern = /item/gu; export function replace(value: string) { return value.replaceAll(pattern, "value"); }\n',
  },
  {
    name: "single-character comparisons",
    rule: "useValidCharacterComparison",
    suffix: "unit.test.ts",
    invalid:
      'export function starts(value: string) { return value.charAt(0) === "ab"; }\n',
    valid:
      'export function starts(value: string) { return value.startsWith("a"); }\n',
  },
  {
    name: "browser runtime globals",
    rule: "noRestrictedGlobals",
    directory: "src",
    suffix: "ts",
    invalid:
      "export function encode(value: string) { return Buffer.from(value); }\n",
    valid:
      "export function encode(value: string) { return new TextEncoder().encode(value); }\n",
  },
  {
    name: "custom input autocomplete tokens",
    rule: "useValidAutocomplete",
    suffix: "tsx",
    invalid:
      'import { Input } from "@/components/ui/input"; export const field = <Input aria-label="Name" autoComplete="full-name" />;\n',
    valid:
      'import { Input } from "@/components/ui/input"; export const field = <Input aria-label="Name" autoComplete="name" />;\n',
  },
  {
    name: "bounded CSS selector classes",
    rule: "noExcessiveSelectorClasses",
    suffix: "css",
    invalid: ".one.two.three.four.five.six { color: inherit; }\n",
    valid: ".one.two.three.four.five { color: inherit; }\n",
  },
  {
    name: "safe Tailwind shorthand classes",
    rule: "useTailwindShorthandClasses",
    suffix: "tsx",
    invalid: 'export const icon = <span className="h-4 w-4 divide-y" />;\n',
    valid: 'export const icon = <span className="size-4 divide-y" />;\n',
  },
  {
    name: "array-compatible arguments",
    rule: "noArrayMethodsOnArguments",
    suffix: "unit.test.ts",
    invalid:
      "export function collect() { return arguments.map((value: string) => value.trim()); }\n",
    valid:
      "export function collect(...values: string[]) { return values.map((value) => value.trim()); }\n",
  },
  {
    name: "non-erasing arithmetic",
    rule: "noErasingOperation",
    suffix: "unit.test.ts",
    invalid: "export function total(value: number) { return value * 0; }\n",
    valid: "export function total(value: number) { return value * 2; }\n",
  },
  {
    name: "direct array predicates",
    rule: "noNegatedArrayPredicate",
    suffix: "unit.test.ts",
    invalid:
      "export function empty(values: readonly string[]) { return !values.some((value) => value.length > 0); }\n",
    valid:
      "export function empty(values: readonly string[]) { return values.every((value) => value.length === 0); }\n",
  },
  {
    name: "in-range numeric formatting",
    rule: "noNumberArgumentOutOfRange",
    suffix: "unit.test.ts",
    invalid:
      "export function format(value: number) { return value.toString(64); }\n",
    valid:
      "export function format(value: number) { return value.toString(16); }\n",
  },
  {
    name: "shared branch cleanup",
    rule: "noSharedBranchCode",
    suffix: "unit.test.ts",
    invalid:
      'export function save(value: boolean) { if (value) { console.error("yes"); console.error("done"); } else { console.error("no"); console.error("done"); } }\n',
    valid:
      'export function save(value: boolean) { if (value) { console.error("yes"); } else { console.error("no"); } console.error("done"); }\n',
  },
  {
    name: "direct operand comparisons",
    rule: "noSubtractionComparison",
    suffix: "unit.test.ts",
    invalid:
      "export function greater(a: number, b: number) { return a - b > 0; }\n",
    valid: "export function greater(a: number, b: number) { return a > b; }\n",
  },
  {
    name: "initialized array callbacks",
    rule: "noUninvokedArrayCallback",
    suffix: "unit.test.ts",
    invalid: 'export const values = new Array(5).map(() => "item");\n',
    valid: 'export const values = Array.from({ length: 5 }, () => "item");\n',
  },
  {
    name: "declared runtime engines without CPU restrictions",
    rule: "usePackageJsonEngines",
    suffix: "json",
    invalid: JSON.stringify(probeManifest),
    valid: JSON.stringify(supportedManifest),
  },
  {
    name: "possible numeric ranges",
    rule: "noConstantComparisons",
    suffix: "unit.test.ts",
    invalid:
      "export function valid(value: number) { return value <= 400 && value > 500; }\n",
    valid:
      "export function valid(value: number) { return value >= 400 && value <= 500; }\n",
  },
  {
    name: "unchained numeric comparisons",
    rule: "noChainedComparison",
    suffix: "unit.test.ts",
    invalid:
      "export function between(a: number, b: number, c: number) { return a < b < c; }\n",
    valid:
      "export function between(a: number, b: number, c: number) { return a < b && b < c; }\n",
  },
  {
    name: "concurrent promise batches",
    rule: "noAwaitInPromiseMethods",
    suffix: "unit.test.ts",
    invalid:
      "export async function load(first: Promise<string>, second: Promise<string>) { return Promise.all([await first, second]); }\n",
    valid:
      "export async function load(first: Promise<string>, second: Promise<string>) { return Promise.all([first, second]); }\n",
  },
  {
    name: "matching event listener identities",
    rule: "noInvalidRemoveEventListener",
    suffix: "unit.test.ts",
    invalid:
      'export function detach(target: EventTarget) { target.removeEventListener("click", () => {}); }\n',
    valid:
      'export function detach(target: EventTarget, listener: EventListener) { target.removeEventListener("click", listener); }\n',
  },
  {
    name: "synchronous event cancellation",
    rule: "noLateEventControl",
    suffix: "unit.test.ts",
    invalid:
      'document.addEventListener("click", async (event) => { await Promise.resolve(); event.preventDefault(); });\n',
    valid:
      'document.addEventListener("click", async (event) => { event.preventDefault(); await Promise.resolve(); });\n',
  },
  {
    name: "consistent map lookup keys",
    rule: "noMismatchedMapKey",
    suffix: "unit.test.ts",
    invalid:
      "export function lookup(values: Map<string, string>, key: string, other: string) { if (values.has(key)) { return values.get(other); } return undefined; }\n",
    valid:
      "export function lookup(values: Map<string, string>, key: string) { if (values.has(key)) { return values.get(key); } return undefined; }\n",
  },
  {
    name: "thrown validation errors",
    rule: "noMissingThrow",
    suffix: "unit.test.ts",
    invalid:
      'export function validate(value: boolean) { if (!value) { new Error("Missing value"); } }\n',
    valid:
      'export function validate(value: boolean) { if (!value) { throw new Error("Missing value"); } }\n',
  },
  {
    name: "reference-safe emptiness checks",
    rule: "noObjectLiteralComparison",
    suffix: "unit.test.ts",
    invalid:
      "export function empty(value: string[]) { return value === []; }\n",
    valid:
      "export function empty(value: string[]) { return value.length === 0; }\n",
  },
  {
    name: "Playwright browser isolation",
    rule: "noPlaywrightUnsafeReferences",
    suffix: "spec.ts",
    invalid: `${playwrightImports}const label = "ready"; test("reads the page", async ({ page }) => { const result = await page.evaluate(() => label); expect(result).toBe(label); });\n`,
    valid: `${playwrightImports}const label = "ready"; test("reads the page", async ({ page }) => { const result = await page.evaluate((value) => value, label); expect(result).toBe(label); });\n`,
  },
  {
    name: "TanStack query return values",
    rule: "noTanstackQueryVoidQueryFn",
    suffix: "unit.test.ts",
    invalid:
      'import { useQuery } from "@tanstack/react-query"; export function useItems() { return useQuery({ queryKey: ["items"], queryFn: async () => { await Promise.resolve("ready"); } }); }\n',
    valid:
      'import { useQuery } from "@tanstack/react-query"; export function useItems() { return useQuery({ queryKey: ["items"], queryFn: async () => Promise.resolve("ready") }); }\n',
  },
  {
    name: "stable query clients",
    rule: "useTanstackQueryStableQueryClient",
    suffix: "tsx",
    invalid:
      'import { QueryClient, QueryClientProvider } from "@tanstack/react-query"; export function Provider() { const client = new QueryClient(); return <QueryClientProvider client={client} />; }\n',
    valid:
      'import { QueryClient, QueryClientProvider } from "@tanstack/react-query"; const client = new QueryClient(); export function Provider() { return <QueryClientProvider client={client} />; }\n',
  },
  {
    name: "direct set sizes",
    rule: "useSetSize",
    suffix: "unit.test.ts",
    invalid:
      "export function size(values: Set<string>) { return [...values].length; }\n",
    valid:
      "export function size(values: Set<string>) { return values.size; }\n",
  },
  {
    name: "console argument spacing",
    rule: "noConsoleSpaces",
    suffix: "unit.test.ts",
    invalid: 'console.error("message ", "details");\n',
    valid: 'console.error("message", "details");\n',
  },
  {
    name: "documented array flattening depth",
    rule: "noMagicArrayFlatDepth",
    suffix: "unit.test.ts",
    invalid: 'export const values = [[["a"]]].flat(2);\n',
    valid:
      'export const values = [[["a"]]].flat(/* Remove both nested list layers. */ 2);\n',
  },
  {
    name: "array mutation return values",
    rule: "noReturnArrayPush",
    suffix: "unit.test.ts",
    invalid:
      "export function append(items: string[], item: string): number { return items.push(item); }\n",
    valid:
      "export function append(items: string[], item: string): void { items.push(item); }\n",
  },
  {
    name: "readable immediate evaluation",
    rule: "noUnreadableIife",
    suffix: "unit.test.ts",
    invalid:
      'export const label = ((value: boolean) => (value ? "yes" : "no"))(true);\n',
    valid:
      'function label(value: boolean): string { return value ? "yes" : "no"; }\nexport const result = label(true);\n',
  },
  {
    name: "bounded stack use",
    rule: "noUselessRecursion",
    suffix: "unit.test.ts",
    invalid:
      "export function countdown(value: number): number { if (value <= 0) { return value; } return countdown(value - 1); }\n",
    valid:
      "export function countdown(value: number): number { let remaining = value; while (remaining > 0) { remaining -= 1; } return remaining; }\n",
  },
  {
    name: "explicit loop conditions",
    rule: "useWhileLoopCondition",
    suffix: "unit.test.ts",
    invalid:
      "export function count(values: readonly string[]): number { let total = 0; while (true) { if (total >= values.length) { break; } total += 1; } return total; }\n",
    valid:
      "export function count(values: readonly string[]): number { let total = 0; while (total < values.length) { total += 1; } return total; }\n",
  },
  {
    name: "textual YAML keys",
    rule: "noYamlBooleanKeys",
    suffix: "yaml",
    invalid: "true: enabled\n",
    valid: '"true": enabled\n',
  },
  {
    directory: "src",
    name: "render-time component factory",
    suffix: "tsx",
    rule: "noComponentHookFactories",
    invalid:
      "export function Parent() { function Child() { return <div />; } return <Child />; }\n",
  },
  {
    directory: "src",
    name: "module-level components",
    suffix: "tsx",
    rule: null,
    valid:
      "function Child() { return <div />; }\nexport function Parent() { return <Child />; }\n",
  },
  {
    directory: "src",
    name: "explicit known cases with an unknown-value fallback",
    suffix: "ts",
    rule: null,
    valid:
      'export function label(value: "ready" | "missing") { switch (value) { case "ready": return "Ready"; case "missing": default: return "Unknown"; } }\n',
  },
  {
    directory: "src",
    name: "native disabled form contracts",
    suffix: "tsx",
    rule: null,
    valid:
      "export const field = <fieldset disabled={true}><legend>Pending</legend></fieldset>;\n",
  },
  {
    directory: "src",
    name: "component callback boolean vocabulary",
    suffix: "ts",
    rule: null,
    valid:
      "export function isDisabled(disabled: boolean) { return disabled; }\n",
  },
  {
    directory: "src",
    name: "independent async lifecycle writes",
    suffix: "ts",
    rule: null,
    valid:
      'const resource: { current: string | null } = { current: "ready" }; export async function clearResource(work: () => Promise<void>) { if (resource.current) { await work(); } resource.current = null; }\n',
  },
  {
    directory: "src",
    name: "explicit nullable platform contracts",
    suffix: "ts",
    rule: null,
    valid: "export function absent(): string | null { return null; }\n",
  },
  {
    directory: "src",
    name: "missing Playwright await",
    suffix: "spec.ts",
    rule: "noPlaywrightMissingAwait",
    invalid: `${playwrightImports}test("shows content", ({ page }) => { expect(page.getByRole("heading")).toBeVisible(); });\n`,
  },
  {
    directory: "src",
    name: "brittle Playwright timeout",
    suffix: "spec.ts",
    rule: "noPlaywrightWaitForTimeout",
    invalid: `${playwrightImports}test("shows content", async ({ page }) => { await page.waitForTimeout(1000); await expect(page.getByRole("heading")).toBeVisible(); });\n`,
  },
  {
    directory: "src",
    name: "empty Playwright fixture pattern",
    suffix: "spec.ts",
    rule: "noEmptyPattern",
    invalid: `${playwrightImports}test("reads the browser", ({}) => { expect(globalThis).toBeDefined(); });\n`,
  },
  {
    directory: "src",
    name: "condition-based Playwright assertion",
    suffix: "spec.ts",
    rule: "usePlaywrightWebFirstAssertions",
    invalid: `${playwrightImports}test("shows content", async ({ page }) => { expect(await page.getByRole("heading").isVisible()).toBe(true); });\n`,
    valid: `${playwrightImports}test("shows content", async ({ page }) => { await expect(page.getByRole("heading")).toBeVisible(); });\n`,
  },
];

const biomeDiagnostic = z.object({
  category: z.string(),
  location: z.object({ path: z.string() }),
  severity: z.string(),
});

function lintBiomeBatch(files: readonly string[], status: 0 | 1) {
  const result = spawnSync(
    join(root, "node_modules/.bin/biome"),
    [
      "lint",
      "--error-on-warnings",
      "--reporter=json",
      "--max-diagnostics=none",
      ...files,
    ],
    { cwd: root, encoding: "utf8" }
  );
  expect(result.status, result.stdout + result.stderr).toBe(status);
  const report = z
    .object({
      summary: z.object({
        diagnosticsNotPrinted: z.literal(0),
        skipped: z.literal(0),
        unchanged: z.number(),
      }),
      diagnostics: z.array(biomeDiagnostic),
    })
    .parse(JSON.parse(result.stdout));
  expect(report.summary.unchanged).toBe(files.length);
  return report.diagnostics;
}

describe("biome rule contracts", () => {
  const errors = new Map<string, string[]>();

  // Share project indexing, not assertions: each violation must be reported
  // against its own file, and the entire corrected batch must be clean.
  beforeAll(() => {
    const directories: string[] = [];
    try {
      const cases = biomeProbes.map((probe) => {
        const directory = mkdtempSync(
          join(root, probe.directory ?? "scripts", "quality-probe-")
        );
        directories.push(directory);
        const file = join(
          directory,
          probe.suffix === "json" ? "package.json" : `probe.${probe.suffix}`
        );
        return { file, probe };
      });
      const writeBatch = (phase: "invalid" | "valid") =>
        cases.flatMap(({ file, probe }) => {
          const source = probe[phase];
          if (source === undefined) {
            return [];
          }
          writeFileSync(file, source);
          return [file];
        });
      const diagnostics = lintBiomeBatch(writeBatch("invalid"), 1);
      const byFile = Map.groupBy(diagnostics, ({ location }) =>
        resolve(root, location.path)
      );
      expect(lintBiomeBatch(writeBatch("valid"), 0)).toEqual([]);
      for (const { file, probe } of cases) {
        const categories = (byFile.get(file) ?? []).flatMap(
          ({ category, severity }) =>
            severity === "error"
              ? [category.slice(category.lastIndexOf("/") + 1)]
              : []
        );
        errors.set(probe.name, categories);
      }
    } finally {
      for (const directory of directories) {
        rmSync(directory, { recursive: true });
      }
    }
  });

  test.each(biomeProbes)("enforces $name", ({ name, rule }) => {
    expect(errors.get(name)).toEqual(
      rule === null ? [] : expect.arrayContaining([rule])
    );
  });
});

const oxlintReportSchema = z.object({
  number_of_files: z.number(),
  diagnostics: z.array(
    z.object({ code: z.string().optional(), filename: z.string() })
  ),
});

function runTypedOxlintBatch(sources: readonly string[], status: 0 | 1) {
  const result = spawnSync(
    join(root, "node_modules/.bin/oxlint"),
    [
      "--config",
      "oxlint.config.ts",
      "--type-aware",
      "--deny-warnings",
      "--format",
      "json",
      ...sources,
    ],
    { cwd: root, encoding: "utf8" }
  );
  expect(result.status, result.stdout + result.stderr).toBe(status);
  const report = oxlintReportSchema.parse(JSON.parse(result.stdout));
  expect(report.number_of_files).toBe(sources.length);
  return report.diagnostics;
}

const domainProbes = [
  {
    name: "readonly inputs",
    rule: "typescript(prefer-readonly-parameter-types)",
    source:
      "export function count(values: string[]): number { return values.length; }\n",
  },
  {
    name: "explicit exported contracts",
    rule: "typescript(explicit-module-boundary-types)",
    source:
      "export function count(values: readonly string[]) { return values.length; }\n",
  },
  {
    name: "impossible conditions",
    rule: "typescript(no-unnecessary-condition)",
    source:
      "export function missing(values: readonly string[]): boolean { return values === undefined; }\n",
  },
  {
    name: "stateful alias imports",
    rule: "eslint(no-restricted-imports)",
    source:
      'import { logger } from "@/lib/diagnostics";\n\nexport function count(values: readonly string[]): number { logger.info("count", values.length); return values.length; }\n',
  },
  {
    name: "relative escapes into platform adapters",
    rule: "eslint(no-restricted-imports)",
    source:
      'import { logger } from "../../diagnostics";\n\nexport function count(values: readonly string[]): number { logger.info("count", values.length); return values.length; }\n',
  },
  {
    name: "React hooks in value transformations",
    rule: "eslint(no-restricted-imports)",
    source:
      'import { useId } from "react";\n\nexport function useDomainId(): string { return useId(); }\n',
  },
  {
    name: "ambient browser state",
    rule: "eslint(no-restricted-globals)",
    source:
      "export function language(): string { return navigator.language; }\n",
  },
  {
    name: "qualified browser state",
    rule: "eslint(no-restricted-globals)",
    source:
      "export function language(): string { return globalThis.navigator.language; }\n",
  },
  {
    name: "browser state through a namespace alias",
    rule: "eslint(no-restricted-globals)",
    source:
      "export function language(): string { const platform = globalThis; return platform.navigator.language; }\n",
  },
  {
    name: "erased adapter type imports",
    rule: null,
    source:
      'import type { DiagnosticLogger } from "@/lib/diagnostics";\n\nexport type LogSink = Readonly<DiagnosticLogger>;\n',
  },
  {
    name: "shared value guards",
    rule: null,
    source:
      'import { isNonEmptyString } from "@/lib/value-guards";\n\nexport function hasText(value: string | undefined): boolean { return isNonEmptyString(value); }\n',
  },
  {
    name: "valid pure transformation",
    rule: null,
    source:
      "export function count(values: readonly string[]): number { return values.length; }\n",
  },
];

describe("pure domain lint", () => {
  const codes = new Map<string, (string | undefined)[]>();

  beforeAll(() => {
    const directory = mkdtempSync(join(root, "src/lib/domain/quality-probe-"));
    try {
      const cases = domainProbes.map(({ name, rule, source }, index) => {
        const file = join(directory, `probe-${index}.ts`);
        writeFileSync(file, source);
        return { file, name, rule };
      });
      const blocked = cases.flatMap(({ file, rule }) =>
        rule === null ? [] : [file]
      );
      const allowed = cases.flatMap(({ file, rule }) =>
        rule === null ? [file] : []
      );
      const diagnostics = runTypedOxlintBatch(blocked, 1);
      expect(runTypedOxlintBatch(allowed, 0)).toEqual([]);
      const byFile = Map.groupBy(diagnostics, ({ filename }) =>
        resolve(root, filename)
      );
      for (const { file, name } of cases) {
        codes.set(
          name,
          (byFile.get(file) ?? []).map(({ code }) => code)
        );
      }
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  test.each(domainProbes)("enforces $name", ({ name, rule }) => {
    expect(codes.get(name)).toEqual(rule === null ? [] : [rule]);
  });
});

test("platform adapters retain capability guards and mutable resource contracts", () => {
  const directory = mkdtempSync(join(root, "src", "quality-probe-"));
  const file = join(directory, "probe.ts");
  try {
    writeFileSync(
      file,
      "export function cancel(controller: AbortController): void { controller.abort(); }\nexport function report(error: unknown): void { globalThis.reportError?.(error); }\n"
    );
    const result = spawnSync(
      join(root, "node_modules/.bin/oxlint"),
      ["--config", "oxlint.config.ts", "--type-aware", "--deny-warnings", file],
      { cwd: root, encoding: "utf8" }
    );
    expect(result.status).toBe(0);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("domain formatter and typed fixes converge without contradictory rewrites", () => {
  const directory = mkdtempSync(join(root, "src/lib/domain", "quality-probe-"));
  const file = join(directory, "probe.ts");
  const formatted =
    "export function count(values: readonly string[]): number {\n  return values.length;\n}\n";
  try {
    writeFileSync(
      file,
      "export function count(values:readonly string[]):number{return values.length;}\n"
    );
    const passes = Array.from({ length: 2 }, () => {
      const biome = spawnSync(
        join(root, "node_modules/.bin/biome"),
        ["check", "--write", file],
        { cwd: root, encoding: "utf8" }
      );
      const oxlint = spawnSync(
        join(root, "node_modules/.bin/oxlint"),
        [
          "--config",
          "oxlint.config.ts",
          "--type-aware",
          "--deny-warnings",
          "--fix",
          file,
        ],
        { cwd: root, encoding: "utf8" }
      );
      return {
        biome: biome.status,
        oxlint: oxlint.status,
        source: readFileSync(file, "utf8"),
      };
    });
    expect(passes).toEqual([
      { biome: 0, oxlint: 0, source: formatted },
      { biome: 0, oxlint: 0, source: formatted },
    ]);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test.each([
  { input: "", fixesEditedFile: false },
  { input: "not JSON", fixesEditedFile: false },
  { input: "{}", fixesEditedFile: false },
  { input: '{"tool_input":{}}', fixesEditedFile: false },
  { input: '{"tool_input":{"file_path":""}}', fixesEditedFile: false },
  { input: '{"tool_input":{"file_path":42}}', fixesEditedFile: false },
  { input: '{"tool_input":{"file_path":"."}}', fixesEditedFile: false },
  {
    input: '{"tool_input":{"file_path":"missing.ts"}}',
    fixesEditedFile: false,
  },
  {
    input: '{"tool_input":{"file_path":"escaped.ts"}}',
    fixesEditedFile: false,
  },
  {
    input: '{"tool_name":"bash","tool_input":{"file_path":"edited.ts"}}',
    fixesEditedFile: false,
  },
  {
    input: '{"tool_input":{"file_path":"edited.ts"}}',
    fixesEditedFile: true,
  },
  {
    input: JSON.stringify({
      tool_name: "apply_patch",
      tool_input: {
        patch: "*** Begin Patch\n*** Update File: edited.ts\n@@\n*** End Patch",
      },
    }),
    fixesEditedFile: true,
  },
])(
  "agent hook fixes only its named file: $input",
  ({ input, fixesEditedFile }) => {
    const directory = mkdtempSync(join(tmpdir(), "querylane-hook-"));
    const outside = mkdtempSync(join(tmpdir(), "querylane-hook-outside-"));
    const escapedSource = join(outside, "external.ts");
    const source = join(directory, "untouched.ts");
    const original = 'export const value={key:"value"};\n';
    try {
      symlinkSync(join(root, "node_modules"), join(directory, "node_modules"));
      writeFileSync(
        join(directory, "package.json"),
        JSON.stringify({ devDependencies: { "@biomejs/biome": "*" } })
      );
      writeFileSync(join(directory, "biome.json"), '{"root":true}');
      writeFileSync(source, original);
      writeFileSync(escapedSource, original);
      symlinkSync(escapedSource, join(directory, "escaped.ts"));
      const editedSource = join(directory, "edited.ts");
      writeFileSync(editedSource, original);
      const result = spawnSync(
        join(root, "node_modules/.bin/ultracite"),
        ["fix", "--hook"],
        { cwd: directory, encoding: "utf8", input }
      );
      expect(result.status).toBe(0);
      expect(readFileSync(source, "utf8")).toBe(original);
      expect(readFileSync(escapedSource, "utf8")).toBe(original);
      expect(readFileSync(editedSource, "utf8")).toBe(
        fixesEditedFile ? 'export const value = { key: "value" };\n' : original
      );
    } finally {
      rmSync(directory, { recursive: true });
      rmSync(outside, { recursive: true });
    }
  }
);

test("tailwind shorthand fixes preserve vertical dividers", () => {
  const directory = mkdtempSync(join(root, "scripts", "quality-probe-"));
  const file = join(directory, "probe.tsx");
  const source = 'export const rows = <div className="divide-y" />;\n';
  try {
    writeFileSync(file, source);
    const result = spawnSync(
      join(root, "node_modules/.bin/biome"),
      ["lint", "--write", "--unsafe", file],
      { cwd: root, encoding: "utf8" }
    );
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(readFileSync(file, "utf8")).toBe(source);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("tailwind sorts cva variant objects using the project stylesheet", () => {
  const result = spawnSync(
    join(root, "node_modules/.bin/biome"),
    [
      "lint",
      "--config-path=biome.jsonc",
      "--write",
      "--unsafe",
      "--only=nursery/useTailwindSortedClasses",
      "--stdin-file-path=src/quality-probe.ts",
    ],
    {
      cwd: root,
      encoding: "utf8",
      input:
        'const variants = cva("", { variants: { size: { small: "px-2 flex" } } });\n',
    }
  );
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('small: "flex px-2"');
});

test.each([
  { value: "0", status: 1 },
  { value: "MetricUnit.UNSPECIFIED", status: 0 },
])("typed lint checks protobuf enum values: $value", ({ value, status }) => {
  const directory = mkdtempSync(join(root, "src", "quality-probe-"));
  const source = join(directory, "probe.ts");
  try {
    writeFileSync(
      source,
      `import { MetricUnit } from "@/protogen/querylane/console/v1alpha1/metrics_pb";\n\nexport const unit: MetricUnit = ${value};\n`
    );
    const result = spawnSync(
      join(root, "node_modules/.bin/oxlint"),
      [
        "--config",
        "oxlint.config.ts",
        "--type-aware",
        "--deny-warnings",
        source,
      ],
      { cwd: root, encoding: "utf8" }
    );
    expect(result.status).toBe(status);
    expect(
      (result.stdout + result.stderr).includes("no-unsafe-enum-assignment")
    ).toBe(status === 1);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

const typedOxlintProbes = [
  {
    rule: "web-first-fixture-assertions",
    invalid:
      'import { expect as verify, test } from "../../e2e/tests/base";\n\ntest("shows content", async ({ page }) => { verify.soft(await page.getByRole("heading").isVisible()).toBe(true); });\n',
    valid:
      'import { expect as verify, test } from "../../e2e/tests/base";\n\ntest("shows content", async ({ page }) => { await verify.soft(page.getByRole("heading")).toBeVisible(); });\n',
  },
  {
    rule: "no-array-reverse",
    invalid:
      "export function reversed(items: string[]) { return items.reverse(); }\n",
    valid:
      "export function reversed(items: string[]) { return items.toReversed(); }\n",
  },
  {
    rule: "related-getter-setter-pairs",
    invalid:
      "export interface Box { get value(): string; set value(next: number); }\n",
    valid:
      "export interface Box { get value(): string; set value(next: string | number); }\n",
  },
  {
    rule: "no-unexpected-multiline",
    invalid:
      "export function read(values: string[]) { const first = values\n[0]; return first; }\n",
    valid: "export function read(values: string[]) { return values[0]; }\n",
  },
  {
    rule: "prefer-includes",
    invalid:
      "export function has(names: string[], name: string) { return names.some((item) => item === name); }\n",
    valid:
      "export function has(names: string[], name: string) { return names.includes(name); }\n",
  },
  {
    rule: "preserve-caught-error",
    invalid:
      'export function load(read: () => void) { try { read(); } catch { throw new Error("Load failed"); } }\n',
    valid:
      'export function load(read: () => void) { try { read(); } catch (error) { throw new Error("Load failed", { cause: error }); } }\n',
  },
  {
    rule: "no-bad-blocks",
    invalid:
      '/* @see https://example.org/status */\nexport const label = "Ready";\n',
    valid:
      '/** @see https://example.org/status */\nexport const label = "Ready";\n',
  },
  {
    rule: "require-asterisk-prefix",
    invalid: '/**\n Missing asterisk.\n */\nexport const label = "Ready";\n',
    valid: '/**\n * Readiness label.\n */\nexport const label = "Ready";\n',
  },
  {
    rule: "require-hyphen-before-param-description",
    invalid:
      "/** @param value The current value. */\nexport function label(value: string): string { return value; }\n",
    valid:
      "/** @param value - The current value. */\nexport function label(value: string): string { return value; }\n",
  },
  {
    rule: "check-tag-names",
    invalid:
      '/** Readiness signal.\n * @todo Restore cancellation.\n */\nexport const status = "ready";\n',
    valid:
      '/** Readiness signal.\n * @see https://example.org/status\n */\nexport const status = "ready";\n',
  },
  {
    rule: "no-warning-comments",
    invalid:
      '/** @todo Replace this placeholder implementation. */\nexport const status = "ready";\n',
    valid:
      '/** The current readiness of the service. */\nexport const status = "ready";\n',
  },
  {
    rule: "no-unsafe-class-instance-assignment",
    invalid:
      'class Label { readonly value: string; constructor(value: string) { this.value = value; } }\nexport const label: Label = { value: "ready" };\n',
    valid:
      'class Label { readonly value: string; constructor(value: string) { this.value = value; } }\nexport const label = new Label("ready");\n',
  },
  {
    rule: "no-floating-promises",
    invalid:
      "export function launch(work: () => Promise<void>): void { work(); }\n",
    valid:
      "export function launch(work: () => Promise<void>): Promise<void> { return work(); }\n",
  },
  {
    rule: "misrefactored-assign-op",
    invalid:
      "export function add(value: number, increment: number): number { value += value + increment; return value; }\n",
    valid:
      "export function add(value: number, increment: number): number { return value + increment; }\n",
  },
  {
    rule: "no-this-in-exported-function",
    invalid:
      "export function read(this: { name: string }): string { return this.name; }\n",
    valid:
      "export function read(value: { name: string }): string { return value.name; }\n",
  },
  {
    rule: "no-chained-type-assertions",
    invalid:
      "export function read(value: number): string { return (value as unknown) as string; }\n",
    valid:
      "export function read(value: number): string { return value.toFixed(0); }\n",
  },
  {
    rule: "no-reduce-accumulator-copy",
    invalid:
      "export const items = [1, 2].reduce<number[]>((result, value) => result.concat(value), []);\n",
    valid: "export const items = [1, 2];\n",
  },
  {
    rule: "no-unknown-type-aliases",
    invalid: "export type Payload = unknown;\n",
    valid:
      'export function isLabel(payload: unknown): payload is string { return typeof payload === "string"; }\n',
  },
  {
    rule: "no-widen-then-assert",
    invalid:
      'const name: unknown = "querylane";\nexport const label = name as string;\n',
    valid: 'const name = "querylane";\nexport const label = name;\n',
  },
];

describe("type-aware Oxlint", () => {
  const codesByRule = new Map<string, (string | undefined)[]>();
  beforeAll(() => {
    const directory = mkdtempSync(join(root, "src", "quality-probe-"));
    const sources = typedOxlintProbes.map((probe) => ({
      ...probe,
      source: join(directory, `${probe.rule}.unit.test.ts`),
    }));
    const paths = sources.map(({ source }) => source);
    try {
      for (const { invalid, source } of sources) {
        writeFileSync(source, invalid);
      }
      const rejected = runTypedOxlintBatch(paths, 1);
      for (const { rule, source } of sources) {
        const codes = rejected
          .filter(({ filename }) => resolve(root, filename) === source)
          .map(({ code }) => code);
        codesByRule.set(rule, codes);
      }
      for (const { source, valid } of sources) {
        writeFileSync(source, valid);
      }
      expect(runTypedOxlintBatch(paths, 0)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true });
    }
  });

  test.each(typedOxlintProbes)(
    "enforces $rule in its own fixture",
    ({ rule }) => {
      const codes = codesByRule.get(rule) ?? [];
      expect(codes.some((code) => code?.endsWith(`(${rule})`) === true)).toBe(
        true
      );
    }
  );
});

test.each(["biome", "oxlint"])(
  "%s rejects invalid source through the real CLI",
  (tool) => {
    const directory = mkdtempSync(join(root, "src", "quality-probe-"));
    const source = join(directory, "probe.ts");
    const args =
      tool === "biome"
        ? ["check", source]
        : ["--config", "oxlint.config.ts", "--deny-warnings", source];
    try {
      writeFileSync(source, "debugger;\n");
      const result = spawnSync(join(root, "node_modules/.bin", tool), args, {
        cwd: root,
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      expect(result.stdout + result.stderr).toMatch(DEBUGGER_RULE_PATTERN);
    } finally {
      rmSync(directory, { recursive: true });
    }
  }
);

function compileProbe(compiler: string, source: string) {
  const temporaryRoot = join(root, "node_modules", ".tmp");
  mkdirSync(temporaryRoot, { recursive: true });
  const directory = mkdtempSync(join(temporaryRoot, "quality-probe-"));
  const config = join(directory, "tsconfig.json");
  try {
    writeFileSync(
      config,
      JSON.stringify({
        extends: join(root, "tsconfig.strict.json"),
        compilerOptions: {
          noEmit: true,
          target: "ESNext",
          module: "ESNext",
          moduleResolution: "Bundler",
          types: ["react"],
        },
        files: [join(directory, "probe.ts"), join(root, "src/types/css.d.ts")],
      })
    );
    writeFileSync(join(directory, "probe.ts"), source);
    return spawnSync(
      join(root, "node_modules/.bin", compiler),
      ["-p", config, "--pretty", "false"],
      { cwd: root, encoding: "utf-8" }
    );
  } finally {
    rmSync(directory, { recursive: true });
  }
}

describe("strict compiler contracts", () => {
  test.each(compilers)(
    "%s permits custom CSS variables without opening arbitrary CSS properties",
    (compiler) => {
      const valid = compileProbe(
        compiler,
        'import type { CSSProperties } from "react"; export const style: CSSProperties = {"--querylane-probe": "1px", color: "red"};'
      );
      expect(valid.status).toBe(0);
      const invalid = compileProbe(
        compiler,
        'import type { CSSProperties } from "react"; export const style: CSSProperties = {querylaneInvalidProperty: "red"};'
      );
      expect(invalid.status).toBe(2);
      expect(invalid.stdout).toContain("TS2353");
    }
  );

  test.each(compilers)(
    "%s rejects unchecked indexing and explicit undefined in optional properties",
    (compiler) => {
      const result = compileProbe(
        compiler,
        "export const values: string[] = []; export const item: string = values[0]; export const options: {enabled?: boolean} = {enabled: undefined};"
      );
      expect(result.status).toBe(2);
      expect(result.stdout).toContain("TS2322");
      expect(result.stdout).toContain("TS2375");
    }
  );
});
