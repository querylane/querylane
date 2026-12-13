import { en } from "zod/locales";
import { z } from "zod/mini";

z.config(en());

const roleDetailSearchSchema = z.object({
  grantsReach: z.optional(z.enum(["owns", "defaults", "public"])),
  grantsSchema: z.optional(z.string()),
  grantsType: z.optional(
    z.enum([
      "tables",
      "views",
      "matviews",
      "sequences",
      "foreign-tables",
      "functions",
      "large-objects",
      "schema",
      "database",
    ])
  ),
  tab: z.optional(
    z.enum(["overview", "grants", "members", "definition", "access-map"])
  ),
});

type RoleDetailSearch = z.infer<typeof roleDetailSearchSchema>;

type RoleTab = NonNullable<RoleDetailSearch["tab"]>;

type GrantsType = NonNullable<RoleDetailSearch["grantsType"]>;

type GrantsReach = NonNullable<RoleDetailSearch["grantsReach"]>;

type GrantsView =
  | { kind: "overview" }
  | { kind: "schema"; schema: string; type?: GrantsType | undefined }
  | { kind: "reach"; reach: GrantsReach };

export type { GrantsReach, GrantsType, GrantsView, RoleDetailSearch, RoleTab };

export { roleDetailSearchSchema };
