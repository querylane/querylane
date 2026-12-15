import { page } from "@rstest/browser";
import { render } from "@rstest/browser-react";
import { expect, test } from "@rstest/core";
import { getByRole } from "@testing-library/dom";
import {
  Combobox,
  ComboboxTrigger,
} from "@/components/ui/querylane/forms/combobox/combobox";
import { createComboboxItems } from "@/components/ui/querylane/forms/combobox/items";
import {
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/querylane/forms/combobox/options";
import {
  ComboboxContent,
  ComboboxInput,
} from "@/components/ui/querylane/forms/combobox/popup";
import { BrowserSurface } from "@/test/browser-surface.test-utils";

interface DatabaseOption {
  id: string;
  name: string;
}

const AsyncDatabasePicker = ({
  options,
  onValueChange,
}: {
  options: readonly DatabaseOption[];
  onValueChange: (id: string | null) => void;
}) => {
  const items = createComboboxItems(options, {
    getLabel: (database) => database.name,
    getValue: (database) => database.id,
  });

  return (
    <BrowserSurface>
      <Combobox items={items} onValueChange={onValueChange}>
        <ComboboxTrigger aria-label="Pick database">
          Pick database
        </ComboboxTrigger>
        <ComboboxContent>
          <ComboboxInput aria-label="Search databases" />
          <ComboboxEmpty>No databases found</ComboboxEmpty>
          <ComboboxList>
            {(database: DatabaseOption) => (
              <ComboboxItem
                key={database.id}
                label={database.name}
                value={database.id}
              >
                {database.name}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </BrowserSurface>
  );
};

test("async results highlight after typing and duplicate labels retain distinct values", async () => {
  const selections: (string | null)[] = [];

  const onValueChange = (id: string | null) => {
    selections.push(id);
  };

  const { rerender } = await render(
    <AsyncDatabasePicker onValueChange={onValueChange} options={[]} />
  );

  await expect
    .element(page.getByRole("combobox", { name: "Pick database" }))
    .toHaveAttribute("aria-haspopup", "dialog");

  await page.getByRole("combobox", { name: "Pick database" }).click();

  const input = page.getByRole("combobox", { name: "Search databases" });

  await input.fill("reports");

  await expect.element(page.getByText("No databases found")).toBeVisible();

  await rerender(
    <AsyncDatabasePicker
      onValueChange={onValueChange}
      options={[
        { id: "primary", name: "reports" },
        { id: "replica", name: "reports" },
      ]}
    />
  );

  const options = page.getByRole("option", { name: "reports", exact: true });

  await expect.element(options.nth(0)).toHaveAttribute("data-highlighted", "");

  expect(
    getByRole(document.body, "status").getBoundingClientRect().height
  ).toBe(0);

  await input.press("ArrowDown");

  await expect.element(options.nth(1)).toHaveAttribute("data-highlighted", "");

  await input.press("Enter");

  expect(selections).toEqual(["replica"]);

  await expect.element(page.getByRole("listbox")).toBeDetached();

  await expect
    .element(page.getByRole("combobox", { name: "Pick database" }))
    .toBeFocused();
});
