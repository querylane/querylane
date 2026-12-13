import type { TableCell } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const ROW_KEY_FIELD = "__rowKey";

const ROW_INDEX_KEY_PREFIX = "\u0000idx-";

interface GridRow {
  cells: Map<string, TableCell | undefined>;
  [ROW_KEY_FIELD]: string;
}

function fallbackRowKey(rowIndex: number) {
  return `${ROW_INDEX_KEY_PREFIX}${rowIndex}`;
}

export type { GridRow };

export { fallbackRowKey, ROW_KEY_FIELD };
