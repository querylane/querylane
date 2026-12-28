import manifest from "../../package.json" with { type: "json" };

const packageFor = (os: string) => JSON.stringify({ ...manifest, os: [os] });

const playwrightImports = 'import { expect, test } from "playwright/test";\n';

export const biomeProbes = [
  {
    name: "forwarded state setters run from events, not render synchronization",
    rule: "useReactCompiler",
    suffix: "tsx",
    invalid:
      'import { useEffect } from "react";\nexport const Panel = ({ open, setOpen }: { open: boolean; setOpen: (value: boolean) => void }) => { useEffect(() => { setOpen(open); }, [open, setOpen]); return null; }\n',
    valid:
      'import { useEffect } from "react";\nexport const Panel = ({ setOpen }: { setOpen: (value: boolean) => void }) => { useEffect(() => { const close = () => { setOpen(false); }; window.addEventListener("blur", close); return () => { window.removeEventListener("blur", close); }; }, [setOpen]); return null; }\n',
  },
  {
    name: "adjacent duplicate checks inside a longer condition",
    rule: "noDuplicateLogicalOperands",
    suffix: "ts",
    invalid:
      "export const canEdit = (admin: boolean, owner: boolean) => admin || owner || owner;\n",
    valid:
      "export const canEdit = (admin: boolean, owner: boolean) => admin || owner;\n",
  },
  {
    name: "work deferred until after an early return",
    rule: "noDeclarationsBeforeEarlyExit",
    suffix: "ts",
    invalid:
      'export const label = (ready: boolean, format: () => string) => { const name = format(); if (!ready) { return "pending"; } return name; }\n',
    valid:
      'export const label = (ready: boolean, format: () => string) => { if (!ready) { return "pending"; } return format(); }\n',
  },
  {
    name: "at most four nested argument calls",
    rule: "noExcessiveNestedCalls",
    suffix: "ts",
    invalid:
      "export const render = (f: (s: string) => string, s: string) => f(f(f(f(f(s)))));\n",
    valid:
      "export const render = (f: (s: string) => string, s: string) => f(f(f(f(s))));\n",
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
    name: "explicit Playwright API imports",
    rule: "noUndeclaredVariables",
    suffix: "e2e.test.ts",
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
      'import { useMutation } from "@tanstack/react-query"; import { useEffect } from "react"; export const useTrackMutation = (report: (pending: boolean) => void) => { const mutation = useMutation({ mutationFn: () => Promise.resolve("ready") }); useEffect(() => { report(mutation.isPending); }, [mutation, report]); }\n',
    valid:
      'import { useMutation } from "@tanstack/react-query"; import { useEffect } from "react"; export const useTrackMutation = (report: (pending: boolean) => void) => { const { isPending } = useMutation({ mutationFn: () => Promise.resolve("ready") }); useEffect(() => { report(isPending); }, [isPending, report]); }\n',
  },
  {
    name: "condition-based Playwright assertion",
    suffix: "e2e.test.ts",
    rule: "usePlaywrightWebFirstAssertions",
    invalid: `${playwrightImports}test("shows content", async ({ page }) => { expect(await page.getByRole("heading").isVisible()).toBe(true); });\n`,
    valid: `${playwrightImports}test("shows content", async ({ page }) => { await expect(page.getByRole("heading")).toBeVisible(); });\n`,
  },
  {
    name: "typed member access",
    rule: "noUnsafeMemberAccess",
    suffix: "unit.test.ts",
    invalid: "export const read = (value: any) => value.name;\n",
    valid: "export const read = (value: { name: string }) => value.name;\n",
  },
  {
    name: "awaited promise results",
    rule: "useAwaitInsteadOfThen",
    suffix: "unit.test.ts",
    invalid:
      "export const read = (task: Promise<string>) => task.then((value) => value.trim());\n",
    valid:
      "export const read = async (task: Promise<string>) => (await task).trim();\n",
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
      'const names = ["red", "blue", "green"];\nexport const known = (name: string) => names.includes(name);\n',
    valid:
      'const names = new Set(["red", "blue", "green"]);\nexport const known = (name: string) => names.has(name);\n',
  },
  {
    name: "known font descriptors",
    rule: "noUnknownAtRuleDescriptor",
    suffix: "css",
    invalid: '@font-face { font-famly: "Probe"; src: local("Probe"); }\n',
    valid: '@font-face { font-family: "Probe"; src: local("Probe"); }\n',
  },
  {
    name: "valid package operating systems",
    rule: "usePackageJsonValidOs",
    suffix: "json",
    invalid: packageFor("macos"),
    valid: packageFor("darwin"),
  },
  {
    name: "case-insensitive exponent markers",
    rule: "useRegexIgnoreCase",
    suffix: "unit.test.ts",
    invalid: "export const exponent = /[eE]/u;\n",
    valid: "export const exponent = /e/iu;\n",
  },
  {
    name: "default imports require a default export",
    rule: "noUnresolvedDefaultImport",
    suffix: "ts",
    invalid: 'import read from "./source"; export const value = read();\n',
    valid: 'import { read } from "./source"; export const value = read();\n',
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
      "export const remove = () => { const items = [1, 2]; delete items[0]; return items; }\n",
    valid:
      "export const remove = () => { const items = [1, 2]; items.shift(); return items; }\n",
  },
  {
    name: "event target across suspension",
    rule: "noLateCurrentTargetAccess",
    suffix: "unit.test.ts",
    invalid:
      'export const listen = (onTarget: (target: EventTarget | null) => void, work: () => Promise<void>) => { document.addEventListener("click", async (event) => { await work(); onTarget(event.currentTarget); }); }\n',
    valid:
      'export const listen = (onTarget: (target: EventTarget | null) => void, work: () => Promise<void>) => { document.addEventListener("click", async (event) => { const target = event.currentTarget; await work(); onTarget(target); }); }\n',
  },
  {
    name: "spreading resolved values",
    rule: "noMisusedSpread",
    suffix: "unit.test.ts",
    invalid: "export const result = { ...Promise.resolve({ id: 1 }) };\n",
    valid:
      'export const read = async (input: Promise<{ id: number }>) => ({ ...(await input), status: "ready" });\n',
  },
];
