import { en } from "zod/locales";
import { z } from "zod/mini";
import { rolesSortSchema } from "@/lib/metadata-table-search";
import type { RoleKind } from "@/lib/role-display";

z.config(en());

const instanceRolesTabSchema = z.enum(["details", "map"]);
const instanceRolesSearchTabSchema = z.enum([
  "details",
  "map",
  "access-map",
  "definition",
]);
const INSTANCE_ROLES_TYPES = [
  "builtin",
  "group",
  "login",
  "repl",
  "super",
] as const satisfies readonly RoleKind[];
const instanceRolesTypeValueSchema = z.enum(INSTANCE_ROLES_TYPES);
const instanceRolesTypeSchema = z.pipe(
  z.optional(z.string()),
  z.transform((value): RoleKind | undefined =>
    isInstanceRolesType(value) ? value : undefined
  )
);

type InstanceRolesTab = z.infer<typeof instanceRolesTabSchema>;
interface InstanceRolesSearch {
  q?: string | undefined;
  sort?: string | undefined;
  tab?: InstanceRolesTab | undefined;
  type?: RoleKind | undefined;
}

function normalizeInstanceRolesTab(
  value: z.infer<typeof instanceRolesSearchTabSchema> | undefined
): InstanceRolesTab | undefined {
  if (value === "access-map") {
    return "map";
  }

  if (value === "definition") {
    return "details";
  }

  return value;
}

const instanceRolesSearchSchema = z.pipe(
  z.object({
    q: z.optional(z.string()),
    sort: rolesSortSchema,
    tab: z.optional(instanceRolesSearchTabSchema),
    type: z.optional(instanceRolesTypeSchema),
  }),
  z.transform((parsed): InstanceRolesSearch => {
    const { q, sort, tab, type } = parsed;
    const search: InstanceRolesSearch = {};
    const normalizedTab = normalizeInstanceRolesTab(tab);

    if (Object.hasOwn(parsed, "sort")) {
      search.sort = sort;
    }

    if (q !== undefined) {
      search.q = q;
    }

    if (normalizedTab !== undefined) {
      search.tab = normalizedTab;
    }

    if (type !== undefined) {
      search.type = type;
    }

    return search;
  })
);

function isInstanceRolesTab(
  value: string | undefined
): value is InstanceRolesTab {
  return value === "details" || value === "map";
}

function isInstanceRolesType(value: string | undefined): value is RoleKind {
  return instanceRolesTypeValueSchema.safeParse(value).success;
}

export type { InstanceRolesSearch, InstanceRolesTab };
export { instanceRolesSearchSchema, isInstanceRolesTab, isInstanceRolesType };
