import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import userEvent from "@testing-library/user-event";
import { SqlEditor } from "@/features/sql-workbench/editor/editor";
import { render } from "@/test/render-ui.test-utils";

const unexpectedAction = () => {
  throw new Error("Indenting must not format or run SQL");
};

test("tab and Shift+Tab still indent when no completion is open", async () => {
  const user = userEvent.setup();
  let sql = "";

  const onChange = (value: string) => {
    sql = value;
  };

  await render(
    <SqlEditor
      ariaLabel="SQL editor"
      onChange={onChange}
      onFormat={unexpectedAction}
      onRunAll={unexpectedAction}
      onRunCurrent={unexpectedAction}
      schema={{}}
      value=""
    />
  );

  const editor = page.getByRole("textbox", { name: "SQL editor" });

  await editor.fill("SELECT 1;");

  await expect.element(page.getByRole("listbox")).toBeDetached();

  await user.keyboard("{Tab}");

  expect(sql).toBe("  SELECT 1;");

  await user.keyboard("{Shift>}{Tab}{/Shift}");

  expect(sql).toBe("SELECT 1;");
});
