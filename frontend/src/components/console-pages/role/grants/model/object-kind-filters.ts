import type { GrantsType } from "@/components/console-pages/role/detail/role-detail-search";
import { roleDetailSearchSchema } from "@/components/console-pages/role/detail/role-detail-search";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const SLUG_TO_OBJECT_TYPE: Record<GrantsType, GrantObjectType> = {
  database: GrantObjectType.DATABASE,
  "foreign-tables": GrantObjectType.FOREIGN_TABLE,
  functions: GrantObjectType.FUNCTION,
  "large-objects": GrantObjectType.LARGE_OBJECT,
  matviews: GrantObjectType.MATERIALIZED_VIEW,
  schema: GrantObjectType.SCHEMA,
  sequences: GrantObjectType.SEQUENCE,
  tables: GrantObjectType.TABLE,
  views: GrantObjectType.VIEW,
};

const slugForObjectType = (type: GrantObjectType) => {
  const slug = Object.entries(SLUG_TO_OBJECT_TYPE).find(
    ([, objectType]) => objectType === type
  )?.[0];

  return roleDetailSearchSchema.shape.grantsType.parse(slug);
};

const FILTER_TOKEN_BY_OBJECT_TYPE: Partial<Record<GrantObjectType, string>> = {
  [GrantObjectType.DATABASE]: "DATABASE",
  [GrantObjectType.SCHEMA]: "SCHEMA",
  [GrantObjectType.TABLE]: "TABLE",
  [GrantObjectType.VIEW]: "VIEW",
  [GrantObjectType.MATERIALIZED_VIEW]: "MATERIALIZED_VIEW",
  [GrantObjectType.SEQUENCE]: "SEQUENCE",
  [GrantObjectType.FOREIGN_TABLE]: "FOREIGN_TABLE",
  [GrantObjectType.FUNCTION]: "FUNCTION",
  [GrantObjectType.LARGE_OBJECT]: "LARGE_OBJECT",
};

const grantObjectTypeFilterToken = (type: GrantObjectType) =>
  FILTER_TOKEN_BY_OBJECT_TYPE[type];

const grantObjectTypeFilterTokenForSlug = (slug: string) => {
  const objectType = Object.entries(SLUG_TO_OBJECT_TYPE).find(
    ([candidate]) => candidate === slug
  )?.[1];

  return objectType === undefined
    ? undefined
    : grantObjectTypeFilterToken(objectType);
};

export {
  grantObjectTypeFilterToken,
  grantObjectTypeFilterTokenForSlug,
  SLUG_TO_OBJECT_TYPE,
  slugForObjectType,
};
