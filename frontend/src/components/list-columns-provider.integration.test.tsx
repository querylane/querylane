import { afterEach, expect, test } from "@rstest/core";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { z } from "zod/mini";
import { UrlListColumnsProvider } from "@/components/list-columns-provider";
import { DataTable } from "@/components/ui/data-table";
import type { DataTableColumnDef } from "@/components/ui/data-table-model";
import { listColumnsSearchSchema } from "@/lib/list-columns";

afterEach(cleanup);
interface Row {
  name: string;
  owner: string;
}
const columns: DataTableColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "owner", header: "Owner" },
];
function Lists() {
  return (
    <>
      <section aria-label="First">
        <DataTable
          columns={columns}
          data={[
            { name: "zebra", owner: "alice" },
            { name: "analytics", owner: "postgres" },
            { name: "omega", owner: "bob" },
          ]}
          tableKey="first"
        />
      </section>
      <section aria-label="Second">
        <DataTable columns={columns} data={[]} tableKey="second" />
      </section>
    </>
  );
}
function testRouter(url: string) {
  const root = createRootRoute({
    validateSearch: z.extend(listColumnsSearchSchema, {
      q: z.optional(z.string()),
    }),
    component: () => (
      <UrlListColumnsProvider>
        <Outlet />
      </UrlListColumnsProvider>
    ),
  });
  const child = createRoute({
    getParentRoute: () => root,
    path: "/lists",
    component: Lists,
  });
  return createRouter({
    routeTree: root.addChildren([child]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}

test("lists show every column, even with a stale column selection in the URL", async () => {
  const router = testRouter(
    `/lists?q=analytics&columns=${encodeURIComponent(JSON.stringify({ first: ["name"] }))}`
  );
  render(<RouterProvider router={router} />);
  const first = await screen.findByRole("region", { name: "First" });
  expect(
    within(first)
      .getAllByRole("columnheader")
      .map((header) => header.textContent)
  ).toEqual(["Name", "Owner"]);
  expect(within(first).queryByRole("button", { name: "Columns" })).toBeNull();
});

test("row sorting and column order survive reload, preserve filters and isolate lists", async () => {
  const user = userEvent.setup();
  const router = testRouter(
    `/lists?q=analytics&columnOrder=${encodeURIComponent(JSON.stringify({ first: ["owner", "name"] }))}`
  );
  render(<RouterProvider router={router} />);
  const first = await screen.findByRole("region", { name: "First" });
  await user.click(
    within(first).getByRole("button", { name: "Name, not sorted" })
  );
  await waitFor(() => {
    expect(router.state.location.search).toEqual({
      q: "analytics",
      listSort: { first: [{ id: "name", desc: false }] },
      columnOrder: { first: ["owner", "name"] },
    });
  });
  expect(within(first).getAllByRole("row")[1]?.textContent).toBe(
    "postgresanalytics"
  );
  expect(
    within(first)
      .getAllByRole("columnheader")
      .map((header) => header.textContent)
  ).toEqual(["Owner", "Name"]);
  const url = router.state.location.href;
  cleanup();
  const restoredRouter = testRouter(url);
  render(<RouterProvider router={restoredRouter} />);
  const restored = await screen.findByRole("region", { name: "First" });
  expect(
    within(restored)
      .getAllByRole("columnheader")
      .map((header) => header.textContent)
  ).toEqual(["Owner", "Name"]);
  expect(within(restored).getAllByRole("row")[1]?.textContent).toBe(
    "postgresanalytics"
  );
  expect(
    within(screen.getByRole("region", { name: "Second" }))
      .getAllByRole("columnheader")
      .map((header) => header.textContent)
  ).toEqual(["Name", "Owner"]);
});

test("malformed shared layouts fall back to usable lists and can be replaced", async () => {
  const user = userEvent.setup();
  const router = testRouter(
    `/lists?q=analytics&columns=${encodeURIComponent(JSON.stringify({ first: "name" }))}&columnOrder=${encodeURIComponent(JSON.stringify({ first: ["owner", 7] }))}&listSort=${encodeURIComponent(JSON.stringify({ first: [{ id: "name", desc: "false" }] }))}`
  );
  render(<RouterProvider router={router} />);

  const first = await screen.findByRole("region", { name: "First" });
  expect(
    within(first)
      .getAllByRole("columnheader")
      .map((header) => header.textContent)
  ).toEqual(["Name", "Owner"]);
  expect(within(first).getAllByRole("row")[1]?.textContent).toBe("zebraalice");

  await user.click(
    within(first).getByRole("button", { name: "Name, not sorted" })
  );
  await waitFor(() => {
    expect(router.state.location.search).toEqual({
      q: "analytics",
      listSort: { first: [{ id: "name", desc: false }] },
    });
  });
  expect(within(first).getAllByRole("row")[1]?.textContent).toBe(
    "analyticspostgres"
  );
});
