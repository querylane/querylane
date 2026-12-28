import { isOneOf } from "@/lib/value-guards";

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

function isTableDetailTab(value: string | undefined): value is TableDetailTab {
  return isOneOf(TABLE_DETAIL_TAB_VALUES, value);
}

export type { TableDetailTab };
export { isTableDetailTab, TABLE_DETAIL_TAB_VALUES };
