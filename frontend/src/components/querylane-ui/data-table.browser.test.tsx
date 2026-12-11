import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import type { SortingState } from "@tanstack/react-table";
import { screen } from "@testing-library/dom";
import { useState } from "react";
import { ScreenshotFrame } from "@/__tests__/browser-test-utils";
import { render } from "@/__tests__/render-ui";
import { DataTable, SortableHeader } from "@/components/ui/data-table";
import { DataTableFilterToolbar } from "@/components/ui/data-table-filter-toolbar";
import type { DataTableColumnDef } from "@/components/ui/data-table-model";
import {
  DataTableDefaultScenario,
  DataTableSortedFilteredScenario,
} from "@/visual-harness/data-grid-scenarios";

interface MetadataRow {
  name: string;
  owner: string;
}

const metadataColumns: DataTableColumnDef<MetadataRow>[] = [
  {
    accessorKey: "name",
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

const metadataRows: MetadataRow[] = Array.from({ length: 30 }, (_, index) => ({
  name: `db_${String(index).padStart(2, "0")}`,
  owner: index % 2 === 0 ? "postgres" : "app_owner",
}));

function PendingToLoadedHarness({ isPending }: { isPending: boolean }) {
  const [filter, setFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  return (
    <DataTable
      columns={metadataColumns}
      data={isPending ? [] : metadataRows}
      distinguishEmpty={true}
      emptyResourceName="databases"
      filterColumn="name"
      filterValue={filter}
      isPending={isPending}
      onFilterChange={setFilter}
      onSortingChange={setSorting}
      pageSize={25}
      sorting={sorting}
      toolbarFilters={
        <DataTableFilterToolbar
          facets={[]}
          onClearAll={() => {
            setFilter("");
          }}
          onSearchChange={setFilter}
          searchPlaceholder="Search databases…"
          searchValue={filter}
        />
      }
    />
  );
}

// Pixels live in e2e/visual/data-table.spec.ts.
test("data table renders an unsorted metadata table by default", async () => {
  await render(
    <ScreenshotFrame>
      <DataTableDefaultScenario />
    </ScreenshotFrame>
  );

  await expect.element(page.getByText("Database instances")).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Instance, not sorted" }))
    .toBeVisible();
});

test("data table applies initial sorting and a controlled filter", async () => {
  await render(
    <ScreenshotFrame>
      <DataTableSortedFilteredScenario />
    </ScreenshotFrame>
  );

  await expect
    .element(page.getByRole("button", { name: "Instance, sorted ascending" }))
    .toBeVisible();
  await expect.element(page.getByText("analytics")).toBeVisible();
});

test("data table preserves search input focus across pending to loaded and resets pagination on keyboard sort", async () => {
  const view = await render(
    <ScreenshotFrame>
      <PendingToLoadedHarness isPending={true} />
    </ScreenshotFrame>
  );

  await expect
    .element(page.getByRole("textbox", { name: "Search databases…" }))
    .toBeVisible();
  const initialElement = screen.getByRole("textbox", {
    name: "Search databases…",
  });
  initialElement.focus();
  expect(document.activeElement).toBe(initialElement);

  await view.rerender(
    <ScreenshotFrame>
      <PendingToLoadedHarness isPending={false} />
    </ScreenshotFrame>
  );

  await expect.element(page.getByText("db_00")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Search databases…" })).toBe(
    initialElement
  );
  expect(initialElement.isConnected).toBe(true);
  expect(document.activeElement).toBe(initialElement);

  await page.getByRole("button", { name: "Next page" }).click();
  await expect.element(page.getByText("Page 2 of 2")).toBeVisible();

  const sortElement = screen.getByRole("button", { name: "Name, not sorted" });
  sortElement.focus();
  await page.keyboard.press("Enter");
  await expect.element(page.getByText("Page 1 of 2")).toBeVisible();
  await expect
    .element(page.getByRole("columnheader", { name: "Name" }))
    .toHaveAttribute("aria-sort", "ascending");

  await page.keyboard.press("Space");
  await expect
    .element(page.getByRole("columnheader", { name: "Name" }))
    .toHaveAttribute("aria-sort", "descending");
  await expect.element(page.getByText("db_29")).toBeVisible();
});
