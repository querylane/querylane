import { createEnv } from "@t3-oss/env-core";
import { en } from "zod/locales";
import { z } from "zod/mini";

z.config(en());

const apiBaseUrl = z.optional(z.union([z.url(), z.literal("")]));

export const env = createEnv({
  client: {
    PUBLIC_API_BASE_URL: z.pipe(
      apiBaseUrl,
      z.transform((value) => value ?? "")
    ),
    PUBLIC_GITHUB_REPO: z.optional(z.string()),
  },
  clientPrefix: "PUBLIC_",
  runtimeEnv: {
    PUBLIC_API_BASE_URL: import.meta.env.PUBLIC_API_BASE_URL,
    PUBLIC_GITHUB_REPO: import.meta.env.PUBLIC_GITHUB_REPO,
  },
});
