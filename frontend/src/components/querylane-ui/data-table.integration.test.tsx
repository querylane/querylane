import { afterEach, expect, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";
import { DataTable } from "@/components/ui/data-table";
import type { DataTableColumnDef } from "@/components/ui/data-table-model";

afterEach(cleanup);

interface Row {
  name: string;
  owner: string;
}
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", enableHiding: false },
  { accessorKey: "owner", header: "Owner" },
];

test("lists always render every column without a column selector", () => {
  render(
    <DataTable
      columns={columns.map((column) => ({ ...column, enableHiding: true }))}
      data={[{ name: "analytics", owner: "postgres" }]}
      tableKey="databases"
    />
  );
  expect(
    screen.getAllByRole("columnheader").map((header) => header.textContent)
  ).toEqual(["Name", "Owner"]);
  expect(screen.getByRole("cell", { name: "analytics" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "postgres" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Columns" })).toBeNull();
});

test("empty lists span the empty state across every column", () => {
  render(<DataTable columns={columns} data={[]} tableKey="empty" />);
  expect(screen.getAllByRole("columnheader")).toHaveLength(2);
  expect(screen.getByRole("cell").getAttribute("colspan")).toBe("2");
});
