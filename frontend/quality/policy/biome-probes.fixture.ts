import manifest from "../../package.json" with { type: "json" };

const packageFor = (os: string) => JSON.stringify({ ...manifest, os: [os] });

export const biomeProbes = [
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
