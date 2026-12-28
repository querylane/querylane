import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import { getByRole } from "@testing-library/dom";
import { DataGridCheckbox } from "@/components/data-grid/table-data-grid/columns/checkbox";
import { render } from "@/test/render-ui.test-utils";

const rejectChangeOnMount = () => {
  throw new Error("Mounting the checkbox must not select rows");
};

test("renders the select-all indeterminate state without a tooltip layer", async () => {
  await render(
    <DataGridCheckbox
      aria-label="Select All"
      checked={false}
      disabled={false}
      indeterminate={true}
      onChange={rejectChangeOnMount}
      tabIndex={0}
    />
  );

  const checkbox = page.getByRole("checkbox", { name: "Select All" });

  await expect.element(checkbox).toBeVisible();

  const checkboxElement = getByRole(document.body, "checkbox", {
    name: "Select All",
  });

  expect(checkboxElement.classList).toContain("rdg-checkbox-input");

  if (!(checkboxElement instanceof HTMLInputElement)) {
    throw new TypeError("Expected checkbox input");
  }

  expect(checkboxElement.indeterminate).toBe(true);

  await expect.element(checkbox).toHaveAttribute("title", "Clear selection");

  await expect.element(page.getByRole("tooltip")).toBeDetached();
});

test("forwards Shift selection through the native checkbox", async () => {
  const selection = { checked: false, shift: false };

  const recordCheckboxChange = (checked: boolean, shift: boolean) => {
    selection.checked = checked;
    selection.shift = shift;
  };

  await render(
    <DataGridCheckbox
      aria-label="Select"
      checked={false}
      disabled={false}
      indeterminate={false}
      onChange={recordCheckboxChange}
      tabIndex={0}
    />
  );

  const checkbox = page.getByRole("checkbox", { name: "Select" });

  await expect.element(checkbox).toBeVisible();

  await checkbox.dispatchEvent("click", { bubbles: true, shiftKey: true });

  expect(selection).toEqual({ checked: true, shift: true });
});
