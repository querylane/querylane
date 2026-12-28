import { env as processEnv } from "node:process";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

const MAX_PORT = 65_535;

const optionalPort = z.preprocess(
  (value) => (value === undefined || value === "" ? undefined : Number(value)),
  z.number().int().min(1).max(MAX_PORT).optional()
);

const booleanFlag = z.preprocess(
  (value) => value === "true" || value === "1",
  z.boolean()
);

export const e2eEnv = createEnv({
  isServer: true,
  runtimeEnv: processEnv,
  server: {
    BASE_URL: z.url().optional(),
    CI: booleanFlag,
    DOCS_BASE_URL: z.url().optional(),
    PLAYWRIGHT_BASE_URL: z.url().optional(),
    PLAYWRIGHT_PORT: optionalPort,
    PORT: optionalPort,
    PUBLIC_API_BASE_URL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.url().optional()
    ),
    QUERYLANE_API_URL: z.url().optional(),
    QUERYLANE_E2E_RECORD_MP4: booleanFlag,
    QUERYLANE_E2E_SKIP_BUILD: booleanFlag,
    QUERYLANE_REQUIRE_EXPLORER_BUDGET: booleanFlag,
  },
});
