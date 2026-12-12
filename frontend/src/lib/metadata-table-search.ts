import type { SortingState } from "@tanstack/react-table";
import { en } from "zod/locales";
import { z } from "zod/mini";

z.config(en());

const ROLE_SORT_VALUES = [
  "none",
  "roleName:asc",
  "roleName:desc",
  "login:asc",
  "login:desc",
  "connLimit:asc",
  "connLimit:desc",
] as const;

const DATABASE_SORT_VALUES = [
  "none",
  "name:asc",
  "name:desc",
  "owner:asc",
  "owner:desc",
  "encoding:asc",
  "encoding:desc",
  "kind:asc",
  "kind:desc",
] as const;

const roleSortValues = z.enum(ROLE_SORT_VALUES);
const databaseSortValues = z.enum(DATABASE_SORT_VALUES);

const rolesSortSchema = z.optional(
  z.pipe(
    z.unknown(),
    z.transform((value): string | undefined => {
      const parsed = roleSortValues.safeParse(value);
      return parsed.success ? parsed.data : undefined;
    })
  )
);

const databasesSortSchema = z.optional(
  z.pipe(
    z.unknown(),
    z.transform((value): string | undefined => {
      const parsed = databaseSortValues.safeParse(value);
      return parsed.success ? parsed.data : undefined;
    })
  )
);

const instanceDatabasesSearchSchema = z.object({ sort: databasesSortSchema });

function metadataSortColumns(kind: "databases" | "roles") {
  const values = kind === "roles" ? ROLE_SORT_VALUES : DATABASE_SORT_VALUES;
  return [
    ...new Set(
      values.flatMap((value) => {
        const [id, direction] = value.split(":");
        return id !== undefined && direction !== undefined ? [id] : [];
      })
    ),
  ];
}

function metadataSorting(
  value: string | undefined,
  defaultColumn?: string
): SortingState {
  if (value === "none") {
    return [];
  }
  if (value === undefined) {
    return defaultColumn !== undefined && defaultColumn !== ""
      ? [{ desc: false, id: defaultColumn }]
      : [];
  }
  const [id, direction] = value.split(":");
  return id !== undefined &&
    id !== "" &&
    (direction === "asc" || direction === "desc")
    ? [{ desc: direction === "desc", id }]
    : [];
}

function metadataSortParam(sorting: SortingState): string {
  const [first] = sorting;
  return first ? `${first.id}:${first.desc ? "desc" : "asc"}` : "none";
}

export {
  databasesSortSchema,
  instanceDatabasesSearchSchema,
  metadataSortColumns,
  metadataSorting,
  metadataSortParam,
  rolesSortSchema,
};
