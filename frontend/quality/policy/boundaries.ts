import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { isRecord, isUnknownArray } from "../../src/lib/value-guards";
import {
  artifactDirectories,
  generatedScopes,
  recordAt,
  recordSchema,
  strings,
} from "./config-values";

const biomeExclusions = new Set([
  ...artifactDirectories.map((directory) => `!!**/${directory}`),
  "!!src/protogen",
  "!src/routeTree.gen.ts",
  "!!**/bun.lock",
  "!!**/bun.lockb",
]);

const toolExclusions = new Set([
  ...artifactDirectories.map((directory) => `${directory}/**`),
  "src/protogen/**",
  "**/*.gen.ts",
  "**/*.gen.tsx",
]);

const disabledEngineRoles = new Set(["markdown.linter", "markdown.formatter"]);

const MINIMUM_BIOME_MAX_SIZE = 1_048_576;

const engines = ["linter", "formatter", "assist"] as const;

const languages = [
  "javascript",
  "json",
  "css",
  "html",
  "yaml",
  "graphql",
  "markdown",
];

const exceptionSchema = z.object({
  scope: z.array(z.string()).min(1),
  rules: z.array(z.string()).min(1),
});

const boundaryInventorySchema = z.object({
  biome: z.array(z.object({ rule: z.string(), decision: z.string() })),
  oxlint: z.array(z.object({ rule: z.string(), decision: z.string() })),
  landmines: z.array(z.object({ rule: z.string(), decision: z.string() })),
  overrideExceptions: z.object({
    biome: z.array(exceptionSchema),
    oxlint: z.array(exceptionSchema),
  }),
});

type OverrideException = z.infer<typeof exceptionSchema>;

function ruleSeverity(configured: unknown) {
  const level = isUnknownArray(configured) ? configured[0] : configured;

  return isRecord(level) ? level["level"] : level;
}

function isErrorLevel(configured: unknown) {
  const level = ruleSeverity(configured);

  return level === "error" || level === "deny" || level === 2;
}

function isOffLevel(configured: unknown) {
  const level = ruleSeverity(configured);

  return level === "off" || level === "allow" || level === 0;
}

async function loadConfig(root: string, file: string) {
  const module: unknown = await import(join(root, file));

  return z.object({ default: recordSchema }).parse(module).default;
}

function readConfig(root: string, file: string) {
  const parsed: unknown = JSON.parse(readFileSync(join(root, file), "utf8"));

  return recordSchema.parse(parsed);
}

function assertExclusions(
  tool: string,
  values: readonly string[],
  approved: ReadonlySet<string>
) {
  for (const value of values) {
    if (!approved.has(value)) {
      throw new Error(`Unreviewed ${tool} exclusion: ${value}`);
    }
  }
}

function assertEngineSwitches(
  config: Record<string, unknown>,
  prefix = "",
  generated = false
) {
  for (const engine of engines) {
    assertEngine(recordAt(config, engine), prefix + engine, generated);
  }

  for (const language of languages) {
    if (config[language] !== undefined) {
      assertEngineSwitches(
        recordAt(config, language),
        `${prefix}${language}.`,
        generated
      );
    }
  }
}

function assertEngine(
  settings: Record<string, unknown>,
  role: string,
  generated: boolean
) {
  if (
    settings["enabled"] === false &&
    !generated &&
    !disabledEngineRoles.has(role)
  ) {
    throw new Error(`Quality engine cannot be disabled: ${role}`);
  }

  if (settings["includes"] !== undefined) {
    const includes = strings(settings["includes"]);

    if (includes.length !== 1 || includes[0] !== "**") {
      throw new Error(`Quality engine cannot narrow coverage: ${role}`);
    }
  }
}

function reviewedException(
  scope: readonly string[],
  rule: string,
  exceptions: readonly OverrideException[]
) {
  const key = JSON.stringify(scope.toSorted());

  return exceptions.some(
    (exception) =>
      JSON.stringify(exception.scope.toSorted()) === key &&
      exception.rules.includes(rule)
  );
}

function assertOverrideLevel({
  tool,
  scope,
  rule,
  value,
  policies,
  exceptions,
}: {
  tool: string;
  scope: readonly string[];
  rule: string;
  value: unknown;
  policies: ReadonlyMap<string, string>;
  exceptions: readonly OverrideException[];
}) {
  const decision = policies.get(rule);
  const errorExpected = decision === "error" || decision === "scoped-error";

  if (
    (errorExpected && isErrorLevel(value)) ||
    (!errorExpected && decision !== undefined && isOffLevel(value))
  ) {
    return;
  }

  if (isOffLevel(value) && reviewedException(scope, rule, exceptions)) {
    return;
  }

  throw new Error(
    `Unreviewed ${tool} override: ${scope.join(", ")} -> ${rule}`
  );
}

function biomeRuleEntries(groups: Record<string, unknown>) {
  return Object.entries(groups).flatMap(([group, rules]) =>
    Object.entries(recordSchema.parse(rules)).flatMap(([name, value]) =>
      name === "preset" || name === "recommended"
        ? []
        : [{ rule: `${group}/${name}`, value }]
    )
  );
}

function assertBiomeOverrides(
  config: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) {
  const overrides = z.array(recordSchema).parse(config["overrides"] ?? []);

  for (const override of overrides) {
    assertBiomeScannerCoverage(recordAt(override, "files"));

    const scope = strings(override["includes"]);

    const generated =
      scope.length > 0 && scope.every((path) => generatedScopes.has(path));

    assertEngineSwitches(override, "", generated);

    const rules = biomeRuleEntries(
      recordAt(recordAt(override, "linter"), "rules")
    );

    for (const { rule, value } of rules) {
      assertOverrideLevel({
        tool: "Biome",
        scope,
        rule,
        value,
        policies,
        exceptions,
      });
    }
  }
}

function assertBiome(
  config: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) {
  const presets = strings(config["extends"]);

  if (presets.length !== 1 || presets[0] !== "ultracite/biome/playwright") {
    throw new Error("Unreviewed Biome preset inheritance");
  }

  const files = recordAt(config, "files");

  assertBiomeScannerCoverage(files);

  const includes = strings(files["includes"]);

  if (!includes.includes("**")) {
    throw new Error("Biome must cover all authored file roles");
  }

  assertExclusions(
    "Biome",
    includes.filter((pattern) => pattern !== "**"),
    biomeExclusions
  );

  if (recordAt(config, "vcs")["useIgnoreFile"] !== false) {
    throw new Error("Biome must not inherit source exclusions from gitignore");
  }

  assertEngineSwitches(config);

  assertBiomeOverrides(config, policies, exceptions);
}

function assertBiomeScannerCoverage(files: Record<string, unknown>) {
  if (strings(files["experimentalScannerIgnores"]).length > 0) {
    throw new Error("Biome scanner exclusions are not permitted");
  }

  const { maxSize } = files;

  if (
    maxSize !== undefined &&
    maxSize !== null &&
    (typeof maxSize !== "number" || maxSize < MINIMUM_BIOME_MAX_SIZE)
  ) {
    throw new Error("Biome file-size coverage cannot be narrowed");
  }
}

function assertOxlint(
  config: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) {
  if (strings(config["extends"]).length > 0) {
    throw new Error(
      "Oxlint presets must remain materialized without inherited overrides"
    );
  }

  const options = recordAt(config, "options");

  if (
    options["typeAware"] !== true ||
    options["maxWarnings"] !== 0 ||
    options["respectEslintDisableDirectives"] !== false
  ) {
    throw new Error("Oxlint must retain type-aware fatal checks");
  }

  assertExclusions("Oxlint", strings(config["ignorePatterns"]), toolExclusions);

  const overrides = z.array(recordSchema).parse(config["overrides"] ?? []);

  for (const override of overrides) {
    assertOxlintOverride(override, policies, exceptions);
  }
}

function assertOxlintOverride(
  override: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) {
  if (Object.keys(override).some((key) => key !== "files" && key !== "rules")) {
    throw new Error(
      "Oxlint overrides cannot alter engine or coverage settings"
    );
  }

  const scope = strings(override["files"]);
  const rules = Object.entries(recordAt(override, "rules"));

  for (const [name, value] of rules) {
    const rule = name.includes("/") ? name : `eslint/${name}`;

    assertOverrideLevel({
      tool: "Oxlint",
      scope,
      rule,
      value,
      policies,
      exceptions,
    });
  }
}

function assertDoctor(config: Record<string, unknown>) {
  if (
    config["lint"] !== true ||
    config["warnings"] !== true ||
    config["scope"] !== "full" ||
    config["blocking"] !== "warning" ||
    config["respectInlineDisables"] !== false
  ) {
    throw new Error("Doctor must retain full fatal analysis");
  }

  const approved = new Set([...toolExclusions, ".rstest/**"]);

  assertExclusions(
    "Doctor",
    strings(recordAt(config, "ignore")["files"]),
    approved
  );

  const surface = recordAt(recordAt(config, "surfaces"), "ciFailure");
  const contexts = strings(surface["includeFileContexts"]);

  if (
    ["test", "story"].some((context) => !contexts.includes(context)) ||
    strings(surface["excludeFileContexts"]).length > 0
  ) {
    throw new Error("Doctor test and story findings must block CI");
  }
}

async function assertLintBoundaries(root: string) {
  const inventory = boundaryInventorySchema.parse(
    readConfig(root, "quality/rule-inventory.json")
  );

  const [biome, oxlint, doctor] = await Promise.all([
    loadConfig(root, "biome.jsonc"),
    loadConfig(root, "oxlint.config.ts"),
    loadConfig(root, "doctor.config.ts"),
  ]);

  assertBiome(
    biome,
    new Map(inventory.biome.map((entry) => [entry.rule, entry.decision])),
    inventory.overrideExceptions.biome
  );

  assertOxlint(
    oxlint,
    new Map(
      [...inventory.oxlint, ...inventory.landmines].map((entry) => [
        entry.rule,
        entry.decision,
      ])
    ),
    inventory.overrideExceptions.oxlint
  );

  assertDoctor(doctor);
}

export { assertLintBoundaries, isErrorLevel, ruleSeverity };
