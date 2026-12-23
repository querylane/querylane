import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

/**
 * A row to export. `cells` is keyed by {@link resultColumnKeys}: the column
 * name when names are unique, which explorer selections always are, and a
 * position-suffixed name for repeated names in ad-hoc SQL results.
 */
interface SelectedRow {
  cells: Map<string, TableCell | undefined>;
}

/**
 * Result columns may repeat a name (`SELECT a.id, b.id`). Every consumer that
 * keys cells by column needs a unique key per position, so repeated names are
 * suffixed with their occurrence; the first occurrence keeps the bare name.
 */
const resultColumnKeys = (columns: readonly TableResultColumn[]) => {
  const seen = new Map<string, number>();

  return columns.map((column) => {
    const count = seen.get(column.columnName) ?? 0;

    seen.set(column.columnName, count + 1);

    return count === 0 ? column.columnName : `${column.columnName}#${count}`;
  });
};

const countRowsWithTruncatedCells = (
  rows: SelectedRow[],
  keys: readonly string[]
) => {
  let count = 0;

  for (const row of rows) {
    for (const key of keys) {
      if (row.cells.get(key)?.truncated === true) {
        count += 1;

        break;
      }
    }
  }

  return count;
};

export type { SelectedRow };

export { countRowsWithTruncatedCells, resultColumnKeys };
