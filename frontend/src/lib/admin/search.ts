"use client";

import { en } from "zod/locales";
import { z } from "zod/mini";

z.config(en());

/** All search param keys used by any page (for retainSearchParams). */
const PAGE_SEARCH_KEYS = [
  "page",
  "q",
  "schema",
  "category",
  "name",
  "sort",
  "tab",
] as const;

/** Zod schema for the instance layout route covering page + all page-local params. */
const instanceLayoutSearchSchema = z.object({
  category: z.optional(z.string()),
  name: z.optional(z.string()),
  page: z.optional(z.string()),
  q: z.optional(z.string()),
  schema: z.optional(z.string()),
  sort: z.optional(z.string()),
  tab: z.optional(z.string()),
});

type InstanceLayoutSearch = z.infer<typeof instanceLayoutSearchSchema>;

export type { InstanceLayoutSearch };

export { instanceLayoutSearchSchema, PAGE_SEARCH_KEYS };
