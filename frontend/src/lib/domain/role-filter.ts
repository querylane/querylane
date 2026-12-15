import { isNonEmptyString } from "@/lib/value-guards";
import {
  buildContainsFilter,
  joinFilterConditions,
  quoteFilterValue,
} from "./aip-filter";

type RoleFilterKind = "builtin" | "group" | "login" | "repl" | "super";

const buildOwnedFilter: ({
  objectType,
  search,
}: Readonly<{
  objectType?: string | undefined;
  search: string;
}>) => string | undefined = ({ objectType, search }) =>
  joinFilterConditions([
    isNonEmptyString(objectType)
      ? `object_type = ${quoteFilterValue(objectType)}`
      : undefined,
    buildGrantSearchFilter(search),
  ]);

const buildGrantSearchFilter = (search: string) => {
  const objectName = buildContainsFilter("object_name", search);

  const schemaName = buildContainsFilter("schema_name", search);

  return isNonEmptyString(objectName) && isNonEmptyString(schemaName)
    ? `(${objectName} OR ${schemaName})`
    : undefined;
};

const buildGrantFilter: ({
  objectType,
  schemaName,
  search,
}: Readonly<{
  objectType?: string | undefined;
  schemaName?: string | undefined;
  search: string;
}>) => string | undefined = ({ objectType, schemaName, search }) =>
  joinFilterConditions([
    schemaName === undefined
      ? undefined
      : `schema_name = ${quoteFilterValue(schemaName)}`,
    isNonEmptyString(objectType)
      ? `object_type = ${quoteFilterValue(objectType)}`
      : undefined,
    buildGrantSearchFilter(search),
  ]);

const roleFilters = {
  builtin: "is_system_role = true",
  super: "is_system_role = false AND attributes.is_superuser = true",
  repl: "is_system_role = false AND attributes.is_superuser = false AND attributes.can_replicate = true AND attributes.can_login = true",
  group:
    "is_system_role = false AND attributes.is_superuser = false AND attributes.can_login = false",
  login:
    "is_system_role = false AND attributes.is_superuser = false AND attributes.can_login = true AND attributes.can_replicate = false",
} satisfies Record<RoleFilterKind, string>;

const roleTypeFilter = (type: RoleFilterKind | undefined) =>
  type === undefined ? undefined : roleFilters[type];

const buildRoleFilter: ({
  query,
  type,
}: Readonly<{
  query: string;
  type?: RoleFilterKind | undefined;
}>) => string | undefined = ({ query, type }) =>
  joinFilterConditions([
    buildContainsFilter("role_name", query),
    roleTypeFilter(type),
  ]);

export { buildGrantFilter, buildOwnedFilter, buildRoleFilter };
