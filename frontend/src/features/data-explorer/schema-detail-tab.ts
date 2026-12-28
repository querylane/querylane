import { isOneOf } from "@/lib/value-guards";

const SCHEMA_DETAIL_TAB_VALUES = ["objects", "map"] as const;

type SchemaDetailTab = (typeof SCHEMA_DETAIL_TAB_VALUES)[number];

function isSchemaDetailTab(
  value: string | undefined
): value is SchemaDetailTab {
  return isOneOf(SCHEMA_DETAIL_TAB_VALUES, value);
}

export type { SchemaDetailTab };
export { isSchemaDetailTab, SCHEMA_DETAIL_TAB_VALUES };
