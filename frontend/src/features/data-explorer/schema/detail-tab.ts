const SCHEMA_DETAIL_TAB_VALUES = ["objects", "map"] as const;

type SchemaDetailTab = (typeof SCHEMA_DETAIL_TAB_VALUES)[number];

const isSchemaDetailTab = (
  value: string | undefined
): value is SchemaDetailTab =>
  SCHEMA_DETAIL_TAB_VALUES.some((tab) => tab === value);

export type { SchemaDetailTab };

export { isSchemaDetailTab, SCHEMA_DETAIL_TAB_VALUES };
