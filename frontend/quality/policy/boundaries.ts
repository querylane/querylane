import { readFileSync } from "node:fs";
import nodePath from "node:path";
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

const ruleSeverity = (configured: unknown) => {
  const level = isUnknownArray(configured) ? configured[0] : configured;

  if (!isRecord(level)) {
    return level;
  }

  const { level: severity } = level;

  return severity;
};

const isErrorLevel = (configured: unknown) => {
  const level = ruleSeverity(configured);

  return level === "error" || level === "deny" || level === 2;
};

const isOffLevel = (configured: unknown) => {
  const level = ruleSeverity(configured);

  return level === "off" || level === "allow" || level === 0;
};

const loadConfig = async (root: string, file: string) => {
  const module: unknown = await import(nodePath.join(root, file));

  return z.object({ default: recordSchema }).parse(module).default;
};

const readConfig = (root: string, file: string) => {
  const parsed: unknown = JSON.parse(
    readFileSync(nodePath.join(root, file), "utf-8")
  );

  return recordSchema.parse(parsed);
};

const assertExclusions = (
  tool: string,
  values: readonly string[],
  approved: ReadonlySet<string>
) => {
  for (const value of values) {
    if (!approved.has(value)) {
      throw new Error(`Unreviewed ${tool} exclusion: ${value}`);
    }
  }
};

const assertEngineSwitches = (
  config: Record<string, unknown>,
  prefix = "",
  generated = false
) => {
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
};

const assertEngine = (
  settings: Record<string, unknown>,
  role: string,
  generated: boolean
) => {
  const { enabled, includes: patterns } = settings;

  if (enabled === false && !generated && !disabledEngineRoles.has(role)) {
    throw new Error(`Quality engine cannot be disabled: ${role}`);
  }

  if (patterns !== undefined) {
    const includes = strings(patterns);

    if (includes.length !== 1 || includes[0] !== "**") {
      throw new Error(`Quality engine cannot narrow coverage: ${role}`);
    }
  }
};

const reviewedException = (
  scope: readonly string[],
  rule: string,
  exceptions: readonly OverrideException[]
) => {
  const key = JSON.stringify(scope.toSorted());

  return exceptions.some(
    (exception) =>
      JSON.stringify(exception.scope.toSorted()) === key &&
      exception.rules.includes(rule)
  );
};

const assertOverrideLevel = ({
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
}) => {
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
};

const biomeRuleEntries = (groups: Record<string, unknown>) =>
  Object.entries(groups).flatMap(([group, rules]) =>
    Object.entries(recordSchema.parse(rules)).flatMap(([name, value]) =>
      name === "preset" || name === "recommended"
        ? []
        : [{ rule: `${group}/${name}`, value }]
    )
  );

const assertBiomeOverrides = (
  config: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) => {
  const { overrides: roles } = config;
  const overrides = z.array(recordSchema).parse(roles ?? []);

  for (const override of overrides) {
    assertBiomeScannerCoverage(recordAt(override, "files"));

    const { includes } = override;
    const scope = strings(includes);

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
};

const assertBiome = (
  config: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) => {
  const { extends: inherited } = config;
  const presets = strings(inherited);

  if (presets.length !== 1 || presets[0] !== "ultracite/biome/playwright") {
    throw new Error("Unreviewed Biome preset inheritance");
  }

  const files = recordAt(config, "files");

  assertBiomeScannerCoverage(files);

  const { includes: patterns } = files;
  const includes = strings(patterns);

  if (!includes.includes("**")) {
    throw new Error("Biome must cover all authored file roles");
  }

  assertExclusions(
    "Biome",
    includes.filter((pattern) => pattern !== "**"),
    biomeExclusions
  );

  const { useIgnoreFile } = recordAt(config, "vcs");

  if (useIgnoreFile !== false) {
    throw new Error("Biome must not inherit source exclusions from gitignore");
  }

  assertEngineSwitches(config);

  assertBiomeOverrides(config, policies, exceptions);
};

const assertBiomeScannerCoverage = (files: Record<string, unknown>) => {
  const { experimentalScannerIgnores, maxSize } = files;

  if (strings(experimentalScannerIgnores).length > 0) {
    throw new Error("Biome scanner exclusions are not permitted");
  }

  if (
    maxSize !== undefined &&
    maxSize !== null &&
    (typeof maxSize !== "number" || maxSize < MINIMUM_BIOME_MAX_SIZE)
  ) {
    throw new Error("Biome file-size coverage cannot be narrowed");
  }
};

const assertOxlint = (
  config: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) => {
  const { extends: inherited, ignorePatterns } = config;

  if (strings(inherited).length > 0) {
    throw new Error(
      "Oxlint presets must remain materialized without inherited overrides"
    );
  }

  const { typeAware, maxWarnings, respectEslintDisableDirectives } = recordAt(
    config,
    "options"
  );

  if (
    typeAware !== true ||
    maxWarnings !== 0 ||
    respectEslintDisableDirectives !== false
  ) {
    throw new Error("Oxlint must retain type-aware fatal checks");
  }

  assertExclusions("Oxlint", strings(ignorePatterns), toolExclusions);

  const { overrides: roles } = config;
  const overrides = z.array(recordSchema).parse(roles ?? []);

  for (const override of overrides) {
    assertOxlintOverride(override, policies, exceptions);
  }
};

const assertOxlintOverride = (
  override: Record<string, unknown>,
  policies: ReadonlyMap<string, string>,
  exceptions: readonly OverrideException[]
) => {
  if (Object.keys(override).some((key) => key !== "files" && key !== "rules")) {
    throw new Error(
      "Oxlint overrides cannot alter engine or coverage settings"
    );
  }

  const { files } = override;
  const scope = strings(files);
  const rules = Object.entries(recordAt(override, "rules"));

  for (const [name, value] of rules) {
    if (name.startsWith("landmines/")) {
      throw new Error(`Landmines rules cannot be overridden: ${name}`);
    }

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
};

const assertDoctor = (config: Record<string, unknown>) => {
  const { lint, warnings, scope, blocking, respectInlineDisables } = config;

  if (
    lint !== true ||
    warnings !== true ||
    scope !== "full" ||
    blocking !== "warning" ||
    respectInlineDisables !== false
  ) {
    throw new Error("Doctor must retain full fatal analysis");
  }

  const approved = new Set([...toolExclusions, ".rstest/**"]);

  const { files } = recordAt(config, "ignore");

  assertExclusions("Doctor", strings(files), approved);

  const { includeFileContexts, excludeFileContexts } = recordAt(
    recordAt(config, "surfaces"),
    "ciFailure"
  );

  const contexts = strings(includeFileContexts);

  if (
    ["test", "story"].some((context) => !contexts.includes(context)) ||
    strings(excludeFileContexts).length > 0
  ) {
    throw new Error("Doctor test and story findings must block CI");
  }
};

const assertLintBoundaries = async (root: string) => {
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
};

export { assertLintBoundaries, isErrorLevel, ruleSeverity };
