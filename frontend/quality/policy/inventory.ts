import { readFileSync } from "node:fs";
import nodePath from "node:path";
import { z } from "zod";

const ROOT = nodePath.resolve(import.meta.dirname, "../..");

const RULE_TOOLS = [
  "biome",
  "oxlint",
  "reactDoctor",
  "shadcn",
  "querylane",
  "landmines",
] as const;

const ruleEntry = z
  .object({
    rule: z.string().min(1),
    decision: z.enum(["error", "scoped-error", "delegated", "inapplicable"]),
    reason: z.string().min(1),
    scope: z.array(z.string().min(1)).min(1).optional(),
    owner: z
      .object({
        tool: z.enum([
          "biome",
          "oxlint",
          "reactDoctor",
          "shadcn",
          "querylane",
          "landmines",
          "typescript",
        ]),
        rule: z.string().min(1),
      })
      .optional(),
  })
  .refine(
    (entry) =>
      (entry.decision === "scoped-error") === (entry.scope !== undefined),
    {
      error: "Only scoped errors must declare their file-role scope",
    }
  )
  .refine(
    (entry) => (entry.decision === "delegated") === (entry.owner !== undefined),
    {
      error: "Only delegated rules must declare an enforcement owner",
    }
  );

const inventorySchema = z.object({
  versions: z.record(
    z.enum([
      "@biomejs/biome",
      "ultracite",
      "@interfere/landmines",
      "oxlint",
      "@shadcn/lint",
      "react-doctor",
      "@cloudflare/oxlint-config",
      "tsrs",
      "typescript",
      "react-scan",
    ]),
    z.string()
  ),
  biome: z.array(ruleEntry),
  oxlint: z.array(ruleEntry),
  reactDoctor: z.array(ruleEntry),
  shadcn: z.array(ruleEntry),
  querylane: z.array(ruleEntry),
  landmines: z.array(ruleEntry),
});

const readJson = (path: string) => {
  const value: unknown = JSON.parse(readFileSync(path, "utf-8"));

  return value;
};

const sourceActions = z.object({ source: z.record(z.string(), z.unknown()) });

const assertDelegatedOwners = async (
  inventory: z.infer<typeof inventorySchema>,
  compiler: ReadonlySet<string>
) => {
  const biomeModule: unknown = await import(nodePath.join(ROOT, "biome.jsonc"));

  const biome = z
    .object({
      default: z.object({
        formatter: z.object({ enabled: z.boolean() }),
        assist: z.object({
          enabled: z.boolean().optional(),
          actions: sourceActions,
        }),
      }),
    })
    .parse(biomeModule).default;

  const assists =
    biome.assist.enabled === false ? {} : biome.assist.actions.source;

  const owners = new Set([
    ...RULE_TOOLS.flatMap((tool) =>
      inventory[tool].flatMap((entry) =>
        entry.decision === "error" ? [`${tool}/${entry.rule}`] : []
      )
    ),
    ...Array.from(compiler, (rule) => `typescript/${rule}`),
    ...Object.entries(assists).flatMap(([rule, level]) =>
      level === "on" ? [`biome/assist/source/${rule}`] : []
    ),
    ...(biome.formatter.enabled ? ["biome/formatter"] : []),
  ]);

  const entries = RULE_TOOLS.flatMap((tool) => inventory[tool]);

  for (const entry of entries) {
    if (entry.decision !== "delegated" || entry.owner === undefined) {
      continue;
    }

    const { tool, rule } = entry.owner;

    if (!owners.has(`${tool}/${rule}`)) {
      throw new Error(
        `Delegated owner is not enforced: ${entry.rule} -> ${tool}/${rule}`
      );
    }
  }
};

const assertToolVersions = (inventory: z.infer<typeof inventorySchema>) => {
  const manifest = z
    .object({
      dependencies: z.record(z.string(), z.string()),
      devDependencies: z.record(z.string(), z.string()),
    })
    .parse(readJson(nodePath.join(ROOT, "package.json")));

  for (const [name, version] of Object.entries(inventory.versions)) {
    if (
      (manifest.devDependencies[name] ?? manifest.dependencies[name]) !==
      version
    ) {
      throw new Error(
        `Review ${name} rules before updating the recorded version.`
      );
    }

    const installed = z
      .object({ version: z.string() })
      .parse(
        readJson(nodePath.join(ROOT, "node_modules", name, "package.json"))
      );

    if (installed.version !== version) {
      throw new Error(
        `Installed ${name} version does not match the reviewed version: ${installed.version} != ${version}.`
      );
    }
  }
};

export {
  assertDelegatedOwners,
  assertToolVersions,
  inventorySchema,
  ROOT,
  readJson,
  ruleEntry,
};
