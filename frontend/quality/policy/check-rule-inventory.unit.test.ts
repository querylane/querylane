import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { beforeAll, expect, test } from "@rstest/core";

const addAuthoredDeclaration = (root: string, extension?: string) => {
  if (extension !== undefined) {
    writeFileSync(
      nodePath.join(root, `src/extra.d.${extension}`),
      "declare const extra: string;\n"
    );
  }
};

const policyCases = [
  {
    config: "quality/rule-inventory.json",
    original: '"versions": {',
    replacement: '"versions": {}, "omittedVersions": {',
    rule: "removed version pins",
    message: "versions",
  },
  {
    config: "biome.jsonc",
    original: '"useUnicodeRegex": { "fix": "unsafe", "level": "error" }',
    replacement: '"useUnicodeRegex": "error"',
    rule: "unreviewed regex fix classification",
    message: "Reviewed quality options changed",
  },
  {
    config: "Taskfile.yaml",
    original: "bun run react-doctor . -y --scope changed",
    replacement: "echo --scope changed",
    rule: "no-op changed Doctor scan",
    message: "Reviewed quality options changed",
  },
  {
    config: "biome.jsonc",
    original: '"globals": []',
    replacement: '"globals": ["expect"]',
    rule: "unreviewed JavaScript global",
    message: "Reviewed quality options changed",
  },
  {
    config: "oxlint.config.ts",
    original: '"jsdoc/no-bad-blocks": "error",',
    replacement: "",
    rule: "inherited preset disabling malformed JSDoc",
    message: "Reviewed error rule is not enforced: jsdoc/no-bad-blocks",
  },
  {
    config: "package.json",
    original: " --no-ignore=vcs",
    replacement: "",
    rule: "letting Git ignore files narrow the lint command",
    message: "Reviewed quality options changed",
  },
  {
    config: "oxlint.config.ts",
    original: '"src/routeTree.gen.ts"',
    replacement: '"**/*.gen.ts"',
    rule: "broadening the generated route exception to every module",
    message: "Unreviewed Oxlint exclusion",
  },
  {
    config: "biome.jsonc",
    original: '"root": true',
    replacement: '"root": false',
    rule: "inactive nested project scanner",
    message: "Reviewed quality options changed",
  },
  {
    config: "biome.jsonc",
    original: '"includes": ["**/*.{js,jsx,mjs,cjs}"]',
    replacement: '"includes": ["**/*.mjs"]',
    rule: "narrowed JavaScript import validation",
    message:
      "Reviewed rule scope is not enforced: correctness/noUnresolvedImports",
  },
  {
    config: "oxlint.config.ts",
    original: '"quality/no-widen-then-assert": "error"',
    replacement: '"quality/no-widen-then-assert": "off"',
    rule: "disabled Cloudflare rule",
    message: "Reviewed quality options changed",
  },
  {
    config: "biome.jsonc",
    original: '"includes": ["src/routeTree.gen.ts", "src/protogen/**"]',
    replacement:
      '"includes": ["src/routeTree.gen.ts", "src/protogen/**", "src/features/**"]',
    rule: "authored source presented as generated",
    message: "Quality engine cannot be disabled",
  },
  {
    config: "package.json",
    original: '"lint": "task lint"',
    replacement: '"lint": "echo lint"',
    rule: "successful no-op lint entrypoint",
    message: "Reviewed quality options changed",
  },
  {
    config: "Taskfile.yaml",
    original: "QUERYLANE_REQUIRE_EXPLORER_BUDGET=1 bun run playwright",
    replacement: "QUERYLANE_REQUIRE_EXPLORER_BUDGET=1 echo playwright",
    rule: "successful no-op browser journey command",
    message: "Reviewed quality options changed",
  },
  {
    config: "tsconfig.authored-declarations.json",
    original: '"src/import-meta-env.d.ts",',
    replacement: '"src/extra.d.ts", "src/import-meta-env.d.ts",',
    extraDeclaration: "ts",
    rule: "new checked authored declaration",
    status: 0,
    message: "Every installed rule has a recorded policy decision.",
  },
  {
    config: "tsconfig.authored-declarations.json",
    original: '"target": "ESNext"',
    replacement: '"target": "esnext"',
    extraDeclaration: "mts",
    rule: "new unchecked authored mts declaration",
    message: "Authored declaration coverage is not enforced: src/extra.d.mts",
  },
  {
    config: "biome.jsonc",
    original: '"overrides": [',
    replacement:
      '"overrides": [{ "includes": ["src/**"], "files": { "maxSize": 1 } },',
    rule: "narrowed per-role Biome file-size coverage",
    message: "Biome file-size coverage cannot be narrowed",
  },
  {
    config: "biome.jsonc",
    original: '"files": {',
    replacement: '"files": { "experimentalScannerIgnores": ["src"],',
    rule: "unreviewed Biome scanner exclusion",
    message: "Biome scanner exclusions are not permitted",
  },
  {
    config: "package.json",
    original: '"@interfere/landmines": "',
    replacement: '"@interfere/landmines": "0.0.0-audit-',
    inventoryChange: {
      original: '"@interfere/landmines": "',
      replacement: '"@interfere/landmines": "0.0.0-audit-',
    },
    rule: "installed version drift",
    message:
      "Installed @interfere/landmines version does not match the reviewed version",
  },
  {
    config: "oxlint.config.ts",
    original: "categories: {",
    replacement: 'extends: ["./quality/unreviewed-oxlint.json"], categories: {',
    rule: "hidden typed inheritance",
    message:
      "Oxlint presets must remain materialized without inherited overrides",
  },
  {
    config: "tsconfig.strict.json",
    original: '"compilerOptions": {',
    replacement: '"exclude": ["public/hidden.js"], "compilerOptions": {',
    rule: "inherited compiler source exclusion",
    message: "Compiler coverage is not enforced: tsconfig.browser-js.json",
  },
  {
    config: "biome.jsonc",
    original: '"includes": ["quality/**/*"]',
    replacement: '"includes": ["src/**/*"]',
    rule: "broadened Node waiver",
    message: "Unreviewed Biome override",
  },
  {
    config: "biome.jsonc",
    original: '"javascript": {',
    replacement: '"javascript": { "linter": { "enabled": false },',
    rule: "disabled JavaScript linting",
    message: "Quality engine cannot be disabled",
  },
  {
    config: "biome.jsonc",
    original: '"useIgnoreFile": false',
    replacement: '"useIgnoreFile": true',
    rule: "gitignore coverage bypass",
    message: "Biome must not inherit source exclusions from gitignore",
  },
  {
    config: "doctor.config.ts",
    original: "files: [",
    replacement: 'files: ["src/features/**",',
    rule: "hidden Doctor source exclusion",
    message: "Unreviewed Doctor exclusion",
  },
  {
    config: "biome.jsonc",
    original: '"noDebugger": "error"',
    replacement: '"noDebugger": "warn"',
    rule: "suspicious/noDebugger",
  },
  {
    config: "doctor.config.ts",
    original: "rules: [],",
    replacement: 'rules: ["react-doctor/no-array-index-key"],',
    rule: "react-doctor/no-array-index-key",
    message: "Doctor rule, tag and per-file suppressions are not permitted",
  },
  {
    config: "quality/rule-inventory.json",
    original: '"tool": "biome",\n        "rule": "suspicious/noConsole"',
    replacement:
      '"tool": "biome",\n        "rule": "suspicious/noReactSpecificProps"',
    rule: "eslint/no-console",
    message:
      "Delegated owner is not enforced: eslint/no-console -> biome/suspicious/noReactSpecificProps",
  },
  {
    config: "oxlint.config.ts",
    original: 'name: "landmines", specifier: "@interfere/landmines"',
    replacement: 'name: "landmines", specifier: "@shadcn/lint"',
    rule: "substituted Landmines plugin alias",
    message: "Reviewed landmines plugin is not enforced",
  },
  {
    config: "oxlint.config.ts",
    original: '"landmines/no-fixed-sleep": "error"',
    replacement: '"landmines/no-fixed-sleep": "off"',
    rule: "landmines/no-fixed-sleep",
  },
  {
    config: "oxlint.config.ts",
    original: '"landmines/no-fixed-sleep": "error"',
    replacement: '"landmines/no-fixed-sleep": "off"',
    inventoryChange: {
      original:
        '"rule": "landmines/no-fixed-sleep",\n      "decision": "error"',
      replacement:
        '"rule": "landmines/no-fixed-sleep",\n      "decision": "inapplicable"',
    },
    rule: "coordinated Landmines downgrade",
    message: "All installed Landmines rules must be errors",
  },
  {
    config: "oxlint.config.ts",
    original: "...react.rules,",
    replacement: '...react.rules, "react/todo": "off",',
    inventoryChange: {
      original: '"rule": "react/todo",\n      "decision": "error"',
      replacement: '"rule": "react/todo",\n      "decision": "inapplicable"',
    },
    rule: "coordinated Ultracite downgrade",
    message: "Ultracite requires an error: react/todo",
  },
  {
    config: "biome.jsonc",
    original: '"noJsxPropsBind": "error"',
    replacement: '"noJsxPropsBind": "off"',
    inventoryChange: {
      original:
        '"rule": "performance/noJsxPropsBind",\n      "decision": "error"',
      replacement:
        '"rule": "performance/noJsxPropsBind",\n      "decision": "inapplicable"',
    },
    rule: "coordinated Biome preset downgrade",
    message: "Ultracite requires an error: performance/noJsxPropsBind",
  },
  {
    config: "oxlint.config.ts",
    original: "overrides: [",
    replacement:
      'overrides: [{ files: ["src/features/**"], rules: { "landmines/no-fixed-sleep": "off" } },',
    inventoryChange: {
      original: '"oxlint": [\n      {\n        "scope":',
      replacement:
        '"oxlint": [{"scope":["src/features/**"],"rules":["landmines/no-fixed-sleep"]}, {\n        "scope":',
    },
    rule: "coordinated Landmines override",
    message: "Landmines rules cannot be overridden",
  },
].map((scenario) => ({
  status: 1,
  message: `Reviewed error rule is not enforced: ${scenario.rule}`,
  ...scenario,
}));

const source = nodePath.resolve(import.meta.dirname, "../..");

const policySources = globSync("quality/{policy,lint}/*.ts", {
  cwd: source,
  exclude: ["**/*.unit.test.ts"],
});

const runPolicy = (scenario: (typeof policyCases)[number]) => {
  const root = mkdtempSync(nodePath.join(tmpdir(), "querylane-rule-policy-"));

  try {
    for (const file of [
      "Taskfile.yaml",
      ...policySources,
      "quality/rule-options.json",
      "quality/testing/test-patterns.ts",
      "src/lib/value-guards.ts",
      "quality/rule-inventory.json",
      "package.json",
      "tsconfig.strict.json",
      "tsconfig.json",
      "tsconfig.node.json",
      "tsconfig.browser-js.json",
      "tsconfig.ui.json",
      "tsconfig.declarations.json",
      "tsconfig.authored-declarations.json",
      "src/import-meta-env.d.ts",
      "src/types/css.d.ts",
      "biome.jsonc",
      "oxlint.config.ts",
      "doctor.config.ts",
    ]) {
      mkdirSync(nodePath.dirname(nodePath.join(root, file)), {
        recursive: true,
      });

      copyFileSync(nodePath.join(source, file), nodePath.join(root, file));
    }

    symlinkSync(
      nodePath.join(source, "node_modules"),
      nodePath.join(root, "node_modules")
    );

    mkdirSync(nodePath.join(root, "public"), { recursive: true });

    writeFileSync(
      nodePath.join(root, "public/quality-probe.js"),
      "export const ready = true;\n"
    );

    writeFileSync(
      nodePath.join(root, "quality/unreviewed-oxlint.json"),
      JSON.stringify({
        overrides: [
          {
            files: ["src/features/**"],
            rules: { "typescript/no-floating-promises": "off" },
          },
        ],
      })
    );

    addAuthoredDeclaration(root, scenario.extraDeclaration);

    const config = nodePath.join(root, scenario.config);
    const original = readFileSync(config, "utf-8");

    const modified = original.replace(scenario.original, scenario.replacement);

    if (modified === original) {
      throw new Error(
        `Missing fixture for ${scenario.rule} in ${scenario.config}`
      );
    }

    writeFileSync(config, modified);

    if (scenario.inventoryChange !== undefined) {
      const inventoryPath = nodePath.join(root, "quality/rule-inventory.json");
      const inventory = readFileSync(inventoryPath, "utf-8");

      const changedInventory = inventory.replace(
        scenario.inventoryChange.original,
        scenario.inventoryChange.replacement
      );

      if (changedInventory === inventory) {
        throw new Error(
          `Missing fixture version: ${scenario.inventoryChange.original}`
        );
      }

      writeFileSync(inventoryPath, changedInventory);
    }

    const result = spawnSync(
      "bun",
      [nodePath.join(root, "quality/policy/check-rule-inventory.ts")],
      { cwd: root, encoding: "utf-8" }
    );

    return result;
  } finally {
    rmSync(root, { recursive: true });
  }
};

const results = new Map<string, ReturnType<typeof runPolicy>>();

beforeAll(() => {
  for (const scenario of policyCases) {
    results.set(scenario.rule, runPolicy(scenario));
  }
});

test.each(policyCases)(
  "enforces reviewed quality policy: $rule",
  ({ rule, status, message }) => {
    const result = results.get(rule);
    const output = [result?.stdout, result?.stderr].join("\n");

    expect(result?.status, output).toBe(status);
    expect(output).toContain(message);
  }
);
