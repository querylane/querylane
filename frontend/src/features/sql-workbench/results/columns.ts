import { create } from "@bufbuild/protobuf";
import { resultColumnKeys } from "@/features/data-explorer/table-data/export/columns";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { TableResultColumnSchema } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

/**
 * The shared grid keys cells by column name. A query can return the same
 * name twice (`SELECT a.id, b.id`), so later duplicates are shown under the
 * export's disambiguated keys (`id#1`); an alias gives them a real name.
 */
const uniqueColumns = (columns: readonly TableResultColumn[]) => {
  const keys = resultColumnKeys(columns);

  return columns.map((column, index) => {
    const key = keys[index] ?? column.columnName;

    return key === column.columnName
      ? column
      : create(TableResultColumnSchema, { ...column, columnName: key });
  });
};

const sqlResultColumnOptions = (columns: readonly TableResultColumn[]) =>
  uniqueColumns(columns).map((column) => ({
    id: column.columnName,
    label: column.columnName,
  }));

export { sqlResultColumnOptions, uniqueColumns };
