const TABLE_DETAIL_TAB_VALUES = [
  "data",
  "columns",
  "keys",
  "partitions",
  "indexes",
  "constraints",
  "policies",
  "triggers",
  "definition",
] as const;

type TableDetailTab = (typeof TABLE_DETAIL_TAB_VALUES)[number];

const isTableDetailTab = (value: string | undefined): value is TableDetailTab =>
  TABLE_DETAIL_TAB_VALUES.some((tab) => tab === value);

const resolveTableTab = (value: string | undefined) =>
  isTableDetailTab(value) ? value : "data";

export type { TableDetailTab };

export { isTableDetailTab, resolveTableTab, TABLE_DETAIL_TAB_VALUES };
