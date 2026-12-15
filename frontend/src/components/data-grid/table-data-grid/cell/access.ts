import type { GridRow } from "@/components/data-grid/table-data-grid/grid-row-model";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const getGridCell = (row: GridRow, column: TableResultColumn) =>
  row.cells.get(column.columnName);

const setGridCell = (
  row: GridRow,
  column: TableResultColumn,
  cell: TableCell | undefined
) => {
  row.cells.set(column.columnName, cell);
};

export { getGridCell, setGridCell };
