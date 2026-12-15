import { create as createProto } from "@bufbuild/protobuf";
import type { Locator } from "@rstest/browser";
import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import { SortPopover } from "@/components/data-grid/table-data-grid/columns/sort-popover";
import { MAX_SORT_COLUMNS } from "@/features/data-explorer/table-data/use-table-data-controller";
import { TableResultColumnSchema } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { render } from "@/test/render-ui.test-utils";

const column = (name: string) =>
  createProto(TableResultColumnSchema, {
    columnName: name,
    dataType: DataType.STRING,
    rawType: "text",
  });

const hoverTooltipTrigger = async (control: Locator) => {
  const tooltipTrigger = page.locator(
    '[data-querylane-slot="tooltip-trigger"]'
  );

  await tooltipTrigger
    .filter({ has: control })
    .or(tooltipTrigger.and(control))
    .last()
    .hover();
};

const rejectSortChange = () => {
  throw new Error("The disabled sort control must not change sorting");
};

test("explains why another sort column cannot be added", async () => {
  const longColumnName = "column_with_a_name_that_needs_an_overflow_tooltip";

  const columns = Array.from({ length: MAX_SORT_COLUMNS }, (_, index) =>
    column(index === 0 ? longColumnName : `column_${index + 1}`)
  );

  await render(
    <SortPopover
      columns={columns}
      onChange={rejectSortChange}
      sortColumns={columns.map((item) => ({
        columnKey: item.columnName,
        direction: "ASC",
      }))}
    />
  );

  await page.getByRole("button", { name: `Sort ${MAX_SORT_COLUMNS}` }).click();

  const firstColumn = page.getByRole("combobox", {
    name: "Sort column 1",
    exact: true,
  });

  await firstColumn.hover();

  await expect.element(page.getByRole("tooltip")).toBeVisible();

  await Promise.all(
    columns.map(async (sortedColumn, index) => {
      await expect
        .element(
          page
            .getByRole("combobox", {
              name: `Sort column ${index + 1}`,
              exact: true,
            })
            .locator('[data-querylane-slot="select-value"]')
            .first()
        )
        .toHaveText(sortedColumn.columnName);

      await expect
        .element(
          page
            .getByRole("combobox", {
              name: `Sort direction ${index + 1}`,
              exact: true,
            })
            .locator('[data-querylane-slot="select-value"]')
            .first()
        )
        .toHaveText("ASC");
    })
  );

  const addSortColumn = page.getByRole("combobox", {
    name: "Add sort column",
  });

  await expect.element(addSortColumn).toBeDisabled();

  await hoverTooltipTrigger(addSortColumn);

  await expect
    .element(
      page
        .getByText(`You can sort by up to ${MAX_SORT_COLUMNS} columns.`)
        .last()
    )
    .toBeVisible();
});
