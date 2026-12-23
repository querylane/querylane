import { deepStrictEqual, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
import manifest from "../../package.json" with { type: "json" };
import { REQUIRED_JOBS } from "./check-ci-gate";

const nodeVersion = readFileSync(
  new URL("../../../.node-version", import.meta.url),
  "utf-8"
).trim();

deepStrictEqual(
  manifest.engines.node,
  `>=${nodeVersion}`,
  "Advertise the same minimum Node version as .node-version"
);

const runtime = z.object({
  NODE_VERSION: z.literal(nodeVersion),
  BUN_VERSION: z
    .string()
    .refine(
      (version) => `bun@${version}` === manifest.packageManager,
      `Expected ${manifest.packageManager} from frontend/package.json`
    ),
});

z.object({ env: runtime }).parse(
  parse(
    readFileSync(
      new URL("../../../.github/workflows/release.yml", import.meta.url),
      "utf-8"
    )
  )
);

const steps = z.array(
  z.object({
    run: z.string().optional(),
    if: z.string().optional(),
    "continue-on-error": z.literal(false).optional(),
  })
);

const job = z.object({
  needs: z.literal("changes"),
  if: z.literal("needs.changes.outputs.frontend == 'true'"),
  "continue-on-error": z.literal(false).optional(),
  steps,
});

const shardMatrix = z.object({ shard: z.array(z.number()) });

const visualJob = job.extend({
  strategy: z.object({
    matrix: shardMatrix,
  }),
});

const gateJob = z.object({
  if: z.literal("always()"),
  needs: z.array(z.string()),
  steps,
  "continue-on-error": z.literal(false).optional(),
});

const workflow = z
  .object({
    on: z.unknown(),
    env: runtime.extend({
      PLAYWRIGHT_IMAGE: z.literal(
        `mcr.microsoft.com/playwright:v${manifest.devDependencies.playwright}-noble`
      ),
    }),
    jobs: z.object({
      changes: z.object({ steps }),
      static: job,
      unit: job,
      integration: job,
      browser: job,
      e2e: job,
      visual: visualJob,
      build: job,
      gate: gateJob,
    }),
  })
  .parse(
    parse(
      readFileSync(
        new URL("../../../.github/workflows/frontend-ci.yml", import.meta.url),
        "utf-8"
      )
    )
  );

const taskfile = z
  .object({ tasks: z.record(z.string(), z.unknown()) })
  .parse(
    parse(
      readFileSync(new URL("../../Taskfile.yaml", import.meta.url), "utf-8")
    )
  );

const command = (task: string) => {
  const { cmds } = z
    .object({ cmds: z.array(z.string()).min(1) })
    .parse(taskfile.tasks[task]);

  return cmds.map((line) => line.replace(" {{.CLI_ARGS}}", "")).join("\n");
};

const requireRun = (jobSteps: z.infer<typeof steps>, expected: string) => {
  ok(
    jobSteps.some(
      (step) => step.if === undefined && step.run?.trim() === expected
    ),
    `Missing mandatory frontend CI command: ${expected}`
  );
};

deepStrictEqual(
  workflow.on,
  {
    pull_request: {
      types: ["opened", "synchronize", "reopened", "ready_for_review"],
    },
  },
  "Frontend CI must cover draft and stacked pull requests"
);

const { changes, gate, visual, unit, integration, browser, e2e, build } =
  workflow.jobs;

requireRun(changes.steps, "bash frontend/quality/ci/detect-changes.sh");

for (const step of [
  "bun run lint",
  "task doctor:dead-code",
  "bun run typecheck",
  "bun run quality/ci/check-ui-sdk-migration.ts",
]) {
  requireRun(workflow.jobs.static.steps, step);
}

requireRun(unit.steps, command("test:unit"));

requireRun(integration.steps, command("test:integration"));

requireRun(browser.steps, command("test:browser"));

requireRun(e2e.steps, command("test:e2e:ci"));

const shards = visual.strategy.matrix.shard;

deepStrictEqual(
  shards,
  Array.from({ length: shards.length }, (_, index) => index + 1)
);

ok(shards.length > 0, "Visual CI requires at least one shard");

requireRun(
  visual.steps,
  `${command("test:visual")} --shard=\${{ matrix.shard }}/${shards.length}`
);

requireRun(build.steps, "bun run build");

requireRun(build.steps, "bun quality/ci/run-react-doctor.ts --publish");

deepStrictEqual(
  new Set(gate.needs),
  new Set(["changes", ...REQUIRED_JOBS]),
  "Gate every frontend job, including the visual matrix"
);

requireRun(
  gate.steps,
  'bun frontend/quality/ci/check-ci-gate.ts "$FRONTEND_CI_NEEDS"'
);
