import { afterEach, expect, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable, SortableHeader } from "@/components/ui/data-table";
import type { DataTableColumnDef } from "@/components/ui/data-table-model";

afterEach(cleanup);

interface Row {
  name: string;
  owner: string;
}
const NAME_HEADER_PATTERN = /Name/u;
const OWNER_HEADER_PATTERN = /Owner/u;
const PAGE_ONE_PATTERN = /Page 1 of/u;
const SHOWING_PATTERN = /Showing/u;

const columns: DataTableColumnDef<Row>[] = [
  {
    accessorKey: "name",
    enableHiding: false,
    header: ({ column }) => (
      <SortableHeader column={column}>Name</SortableHeader>
    ),
  },
  {
    accessorKey: "owner",
    header: ({ column }) => (
      <SortableHeader column={column}>Owner</SortableHeader>
    ),
  },
];

const rows: Row[] = [
  { name: "beta", owner: "zoe" },
  { name: "alpha", owner: "alex" },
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

test("keyboard sorting cycles accessible aria-sort announcements", async () => {
  const user = userEvent.setup();
  render(
    <DataTable
      columns={columns}
      data={rows}
      initialSorting={[{ desc: false, id: "name" }]}
    />
  );
  expect(
    screen
      .getByRole("columnheader", { name: NAME_HEADER_PATTERN })
      .getAttribute("aria-sort")
  ).toBe("ascending");
  const owner = screen.getByRole("button", { name: "Owner, not sorted" });
  owner.focus();
  await user.keyboard("{Enter}");
  expect(
    screen
      .getByRole("columnheader", { name: NAME_HEADER_PATTERN })
      .getAttribute("aria-sort")
  ).toBe("none");
  expect(
    screen
      .getByRole("columnheader", { name: OWNER_HEADER_PATTERN })
      .getAttribute("aria-sort")
  ).toBe("ascending");
  await user.keyboard(" ");
  expect(
    screen
      .getByRole("columnheader", { name: OWNER_HEADER_PATTERN })
      .getAttribute("aria-sort")
  ).toBe("descending");
  await user.keyboard("{Enter}");
  expect(
    screen
      .getByRole("columnheader", { name: OWNER_HEADER_PATTERN })
      .getAttribute("aria-sort")
  ).toBe("none");
});

test("pending metadata retains headers and toolbar, reserves footer, then refresh retains real rows", () => {
  const { rerender } = render(
    <DataTable
      columns={columns}
      data={[]}
      distinguishEmpty={true}
      emptyResourceName="databases"
      isPending={true}
      toolbarFilters={<span>Filters</span>}
    />
  );
  expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("true");
  expect(screen.getByRole("status").textContent).toBe("Loading databases…");
  expect(screen.getAllByRole("columnheader")).toHaveLength(2);
  expect(screen.getByText("Filters")).toBeTruthy();
  expect(screen.queryByText("No databases available.")).toBeNull();
  expect(screen.queryByText(PAGE_ONE_PATTERN)).toBeNull();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(
    screen.getByRole("table").querySelectorAll('tbody tr[aria-hidden="true"]')
      .length
  ).toBeGreaterThan(0);

  rerender(
    <DataTable
      columns={columns}
      data={rows}
      distinguishEmpty={true}
      emptyResourceName="databases"
      isPending={false}
      isRefreshing={true}
    />
  );
  expect(screen.getByText("beta")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Refreshing databases…");
  expect(screen.getByText(SHOWING_PATTERN)).toBeTruthy();

  rerender(
    <DataTable
      columns={columns}
      data={[]}
      distinguishEmpty={true}
      emptyResourceName="databases"
    />
  );
  expect(screen.getByText("No databases available.")).toBeTruthy();

  rerender(
    <DataTable
      columns={columns}
      data={[]}
      distinguishEmpty={true}
      emptyResourceName="databases"
      filterColumn="name"
      filterValue="missing"
      onFilterChange={() => undefined}
    />
  );
  expect(screen.getByText("No databases found")).toBeTruthy();
});

test("controlled sorting reorders all loaded rows before pagination and responds to external state", async () => {
  const user = userEvent.setup();
  const changes: unknown[] = [];
  const { rerender } = render(
    <DataTable
      columns={columns}
      data={rows}
      distinguishEmpty={true}
      onSortingChange={(value) => {
        changes.push(value);
      }}
      sorting={[{ desc: false, id: "name" }]}
    />
  );
  expect(screen.getAllByRole("cell")[0]?.textContent).toBe("alpha");
  await user.click(
    screen.getByRole("button", { name: "Name, sorted ascending" })
  );
  expect(changes).toEqual([[{ desc: true, id: "name" }]]);
  rerender(
    <DataTable
      columns={columns}
      data={rows}
      distinguishEmpty={true}
      onSortingChange={(value) => {
        changes.push(value);
      }}
      sorting={[{ desc: true, id: "name" }]}
    />
  );
  expect(screen.getAllByRole("cell")[0]?.textContent).toBe("beta");
});
