import type { RowData } from "@tanstack/react-table";
import { DataTable as BaseDataTable } from "@/components/ui/tables/data-table/data-table";
import type { DataTableProps } from "@/components/ui/tables/data-table/props";

function DataTable<Row extends RowData>({
  density,
  ...props
}: Omit<DataTableProps<Row>, "tableClassName"> & { density?: "metadata" }) {
  return (
    <BaseDataTable<Row>
      {...props}
      tableClassName={density === "metadata" ? "text-sm" : undefined}
    />
  );
}

export { DataTable };
