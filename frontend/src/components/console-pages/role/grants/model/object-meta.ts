import {
  Box,
  Code,
  Database,
  ExternalLink,
  Eye,
  FolderTree,
  Hash,
  Layers,
  Table2,
} from "lucide-react";
import type { ComponentType } from "react";
import { GrantObjectType } from "@/protogen/querylane/console/v1alpha1/role_pb";

const TABLE_LIKE_TYPES = new Set<GrantObjectType>([
  GrantObjectType.TABLE,
  GrantObjectType.VIEW,
  GrantObjectType.MATERIALIZED_VIEW,
  GrantObjectType.FOREIGN_TABLE,
]);

const GRANT_OBJECT_META: Record<
  GrantObjectType,
  { icon: ComponentType<{ className?: string }>; label: string }
> = {
  [GrantObjectType.UNSPECIFIED]: { icon: Box, label: "Object" },
  [GrantObjectType.DATABASE]: { icon: Database, label: "Database" },
  [GrantObjectType.SCHEMA]: { icon: FolderTree, label: "Schema" },
  [GrantObjectType.TABLE]: { icon: Table2, label: "Table" },
  [GrantObjectType.VIEW]: { icon: Eye, label: "View" },
  [GrantObjectType.MATERIALIZED_VIEW]: {
    icon: Layers,
    label: "Materialized view",
  },
  [GrantObjectType.SEQUENCE]: { icon: Hash, label: "Sequence" },
  [GrantObjectType.FOREIGN_TABLE]: {
    icon: ExternalLink,
    label: "Foreign table",
  },
  [GrantObjectType.FUNCTION]: { icon: Code, label: "Function" },
  [GrantObjectType.LARGE_OBJECT]: { icon: Box, label: "Large object" },
};

const getObjectTypeLabel = (objectType: GrantObjectType) =>
  (
    GRANT_OBJECT_META[objectType] ??
    GRANT_OBJECT_META[GrantObjectType.UNSPECIFIED]
  ).label;

const FLAT_TYPES = new Set<GrantObjectType>([
  GrantObjectType.DATABASE,
  GrantObjectType.SCHEMA,
  GrantObjectType.LARGE_OBJECT,
]);

const RELATION_TYPES = new Set<GrantObjectType>([
  GrantObjectType.TABLE,
  GrantObjectType.VIEW,
  GrantObjectType.MATERIALIZED_VIEW,
  GrantObjectType.SEQUENCE,
  GrantObjectType.FOREIGN_TABLE,
  GrantObjectType.FUNCTION,
]);

const TYPE_UNIT: Partial<Record<GrantObjectType, string>> = {
  [GrantObjectType.TABLE]: "table",
  [GrantObjectType.VIEW]: "view",
  [GrantObjectType.MATERIALIZED_VIEW]: "materialized view",
  [GrantObjectType.SEQUENCE]: "sequence",
  [GrantObjectType.FOREIGN_TABLE]: "foreign table",
  [GrantObjectType.FUNCTION]: "function",
  [GrantObjectType.LARGE_OBJECT]: "large object",
};

export {
  FLAT_TYPES,
  GRANT_OBJECT_META,
  getObjectTypeLabel,
  RELATION_TYPES,
  TABLE_LIKE_TYPES,
  TYPE_UNIT,
};
