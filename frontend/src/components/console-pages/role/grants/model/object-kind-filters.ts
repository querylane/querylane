import {
  type GrantsType,
  roleDetailSearchSchema,
} from "@/components/console-pages/role/detail/role-detail-search";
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

function slugForObjectType(type: GrantObjectType) {
  const slug = Object.entries(SLUG_TO_OBJECT_TYPE).find(
    ([, objectType]) => objectType === type
  )?.[0];

  return roleDetailSearchSchema.shape.grantsType.parse(slug);
}

function grantObjectTypeFilterToken(type: GrantObjectType) {
  switch (type) {
    case GrantObjectType.DATABASE:
      return "DATABASE";
    case GrantObjectType.SCHEMA:
      return "SCHEMA";
    case GrantObjectType.TABLE:
      return "TABLE";
    case GrantObjectType.VIEW:
      return "VIEW";
    case GrantObjectType.MATERIALIZED_VIEW:
      return "MATERIALIZED_VIEW";
    case GrantObjectType.SEQUENCE:
      return "SEQUENCE";
    case GrantObjectType.FOREIGN_TABLE:
      return "FOREIGN_TABLE";
    case GrantObjectType.FUNCTION:
      return "FUNCTION";
    case GrantObjectType.LARGE_OBJECT:
      return "LARGE_OBJECT";
    case GrantObjectType.UNSPECIFIED:
    default:
      return undefined;
  }
}

function grantObjectTypeFilterTokenForSlug(slug: string) {
  const objectType = Object.entries(SLUG_TO_OBJECT_TYPE).find(
    ([candidate]) => candidate === slug
  )?.[1];

  return objectType === undefined
    ? undefined
    : grantObjectTypeFilterToken(objectType);
}

export {
  grantObjectTypeFilterToken,
  grantObjectTypeFilterTokenForSlug,
  SLUG_TO_OBJECT_TYPE,
  slugForObjectType,
};
