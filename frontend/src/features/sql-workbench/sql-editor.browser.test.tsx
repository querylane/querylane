import type { SQLNamespace } from "@codemirror/lang-sql";
import { type Locator, page } from "@rstest/browser";
import { afterEach, expect, rs, test } from "@rstest/core";
import { render } from "@/__tests__/render-ui";
import { Button } from "@/components/ui/button";
import { SqlEditor } from "@/features/sql-workbench/sql-editor";
import {
  DEFAULT_SCHEMA,
  relationKey,
} from "@/features/sql-workbench/sql-relation";
import type { CompletionScope } from "@/features/sql-workbench/use-sql-completion-namespace";
import { KEYBOARD_SHORTCUTS } from "@/lib/keyboard-shortcut-registry";

// Advances fake Date cleanly past CodeMirror's default 75 ms interactionDelay
// guard without pinning tests to an internal threshold.
const COMPLETION_INTERACTION_ADVANCE_MS = 1000;
const SINGLE_LETTER_KEY_PATTERN = /^[a-z]$/iu;
const TOTAL_CENTS_OPTION_PATTERN = /^total_cents\s*integer · orders$/u;
const TOTAL_TAX_OPTION_PATTERN = /total_tax/u;

const ORDERS_SCHEMA: SQLNamespace = {
  public: {
    orders: ["id", "total_cents"],
    orders_archive: ["id", "archived_at", "total_tax"],
  },
};

const ORDERS_COMPLETION_SCOPE: CompletionScope = {
  columnsByRelation: new Map([
    [
      relationKey({ name: "orders", schema: DEFAULT_SCHEMA }),
      [
        { isPrimaryKey: true, name: "id", type: "bigint" },
        { isPrimaryKey: false, name: "total_cents", type: "integer" },
      ],
    ],
    [
      relationKey({ name: "orders_archive", schema: DEFAULT_SCHEMA }),
      [
        { isPrimaryKey: true, name: "id", type: "bigint" },
        { isPrimaryKey: false, name: "archived_at", type: "timestamptz" },
        { isPrimaryKey: false, name: "total_tax", type: "integer" },
      ],
    ],
  ]),
  defaultSchema: DEFAULT_SCHEMA,
  relations: [
    {
      isMaterialized: false,
      kind: "table",
      name: "orders",
      schema: DEFAULT_SCHEMA,
    },
    {
      isMaterialized: false,
      kind: "table",
      name: "orders_archive",
      schema: DEFAULT_SCHEMA,
    },
  ],
};

afterEach(() => {
  rs.useRealTimers();
});

function playwrightShortcutForRegistryId(
  id: "editor.format" | "editor.run" | "editor.run-all"
): string {
  const entry = KEYBOARD_SHORTCUTS.find((shortcut) => shortcut.id === id);
  const step = entry?.bindings[0]?.[0];
  if (!step) {
    throw new Error(`Missing shortcut binding in registry for ${id}`);
  }
  const parts: string[] = [];
  if ("shift" in step && step.shift) {
    parts.push("Shift");
  }
  if ("primary" in step && step.primary) {
    parts.push("ControlOrMeta");
  }
  const key = SINGLE_LETTER_KEY_PATTERN.test(step.key)
    ? `Key${step.key.toUpperCase()}`
    : step.key;
  parts.push(key);
  return parts.join("+");
}

async function renderEditor({
  completionScope,
  includeNextControl = false,
  schema = ORDERS_SCHEMA,
  value = "",
}: {
  completionScope?: CompletionScope | undefined;
  includeNextControl?: boolean | undefined;
  schema?: SQLNamespace | undefined;
  value?: string | undefined;
} = {}) {
  const onChange = rs.fn<(text: string) => void>();
  const onFormat = rs.fn<() => void>();
  const onRunAll = rs.fn<() => void>();
  const onRunCurrent = rs.fn<() => void>();

  await render(
    <div>
      <SqlEditor
        ariaLabel="SQL editor"
        completionScope={completionScope}
        onChange={onChange}
        onFormat={onFormat}
        onRunAll={onRunAll}
        onRunCurrent={onRunCurrent}
        schema={schema}
        value={value}
      />
      {includeNextControl ? <Button type="button">After editor</Button> : null}
    </div>
  );

  return {
    afterButton: page.getByRole("button", { name: "After editor" }),
    editor: page.getByRole("textbox", { name: "SQL editor" }),
    onChange,
    onFormat,
    onRunAll,
    onRunCurrent,
  };
}

async function captureTrustedKeydowns(action: () => Promise<void>) {
  const trustedStates: boolean[] = [];
  function onKeydown(event: KeyboardEvent) {
    trustedStates.push(event.isTrusted);
  }
  document.addEventListener("keydown", onKeydown, { capture: true });
  try {
    await action();
  } finally {
    document.removeEventListener("keydown", onKeydown, { capture: true });
  }
  expect(trustedStates.length).toBeGreaterThan(0);
  expect(trustedStates.every(Boolean)).toBe(true);
}

async function pressNativeKey(key: string) {
  await captureTrustedKeydowns(async () => {
    await page.keyboard.press(key);
  });
}

async function typeNativeSql(editor: Locator, text: string) {
  await captureTrustedKeydowns(async () => {
    await editor.pressSequentially(text);
  });
}

test.each([
  { selectArchive: false, table: "orders" },
  { selectArchive: true, table: "orders_archive" },
])(
  "tab completes the highlighted table $table without indenting SQL",
  async ({ selectArchive, table }) => {
    rs.useFakeTimers({ now: 0, toFake: ["Date"] });
    const { editor, onChange } = await renderEditor();

    await typeNativeSql(editor, "SELECT * FROM ord");
    await expect
      .element(page.getByRole("option", { name: "orders", exact: true }))
      .toHaveAttribute("aria-selected", "true");

    // Advance only Date past CodeMirror's interaction guard; real timers
    // and Chromium events stay active with no wall-time wait.
    rs.advanceTimersByTime(COMPLETION_INTERACTION_ADVANCE_MS);
    if (selectArchive) {
      await pressNativeKey("ArrowDown");
    }
    await expect
      .element(page.getByRole("option", { name: table, exact: true }))
      .toHaveAttribute("aria-selected", "true");
    await pressNativeKey("Tab");

    await expect.element(editor).toHaveText(`SELECT * FROM ${table}`);
    expect(onChange).toHaveBeenLastCalledWith(`SELECT * FROM ${table}`);
    await expect.element(page.getByRole("listbox")).toBeDetached();
    await expect.element(editor).toBeFocused();
  }
);

test("arrow keys navigate table completions and Enter accepts without inserting a newline", async () => {
  rs.useFakeTimers({ now: 0, toFake: ["Date"] });
  const { editor, onChange } = await renderEditor();

  await typeNativeSql(editor, "SELECT * FROM ord");
  const ordersOption = page.getByRole("option", {
    name: "orders",
    exact: true,
  });
  const archiveOption = page.getByRole("option", {
    name: "orders_archive",
    exact: true,
  });
  await expect.element(ordersOption).toHaveAttribute("aria-selected", "true");

  rs.advanceTimersByTime(COMPLETION_INTERACTION_ADVANCE_MS);
  await pressNativeKey("ArrowDown");
  await expect.element(archiveOption).toHaveAttribute("aria-selected", "true");

  await pressNativeKey("ArrowUp");
  await expect.element(ordersOption).toHaveAttribute("aria-selected", "true");

  await pressNativeKey("Enter");
  await expect.element(editor).toHaveText("SELECT * FROM orders");
  expect(onChange).toHaveBeenLastCalledWith("SELECT * FROM orders");
  await expect.element(page.getByRole("listbox")).toBeDetached();
  await expect.element(editor).toBeFocused();
});

test("native typing triggers contextual keyword and column completions", async () => {
  rs.useFakeTimers({ now: 0, toFake: ["Date"] });
  const { editor, onChange } = await renderEditor({
    completionScope: ORDERS_COMPLETION_SCOPE,
  });

  await typeNativeSql(editor, "SEL");
  await expect
    .element(page.getByRole("option", { name: "SELECT", exact: true }))
    .toHaveAttribute("aria-selected", "true");

  rs.advanceTimersByTime(COMPLETION_INTERACTION_ADVANCE_MS);
  await pressNativeKey("Enter");
  await expect.element(editor).toHaveText("SELECT");
  expect(onChange).toHaveBeenLastCalledWith("SELECT");
  await expect.element(page.getByRole("listbox")).toBeDetached();

  await typeNativeSql(editor, " * FROM orders WHERE tot");
  await expect
    .element(page.getByRole("option", { name: TOTAL_CENTS_OPTION_PATTERN }))
    .toHaveAttribute("aria-selected", "true");
  // Prove FROM-table scoping: orders_archive.total_tax exists in the schema
  // and completion scope, but must not be offered when querying orders.
  await expect
    .element(page.getByRole("option", { name: TOTAL_TAX_OPTION_PATTERN }))
    .toBeDetached();

  rs.advanceTimersByTime(COMPLETION_INTERACTION_ADVANCE_MS);
  await pressNativeKey("Tab");
  await expect
    .element(editor)
    .toHaveText("SELECT * FROM orders WHERE total_cents");
  expect(onChange).toHaveBeenLastCalledWith(
    "SELECT * FROM orders WHERE total_cents"
  );
  await expect.element(page.getByRole("listbox")).toBeDetached();
  await expect.element(editor).toBeFocused();
});

test("escape dismisses completion without altering SQL or losing editor focus", async () => {
  const { editor, onChange } = await renderEditor();

  await typeNativeSql(editor, "SELECT * FROM ord");
  await expect
    .element(page.getByRole("option", { name: "orders", exact: true }))
    .toHaveAttribute("aria-selected", "true");

  const changesBeforeEscape = onChange.mock.calls.length;
  await pressNativeKey("Escape");
  await expect.element(page.getByRole("listbox")).toBeDetached();
  expect(onChange).toHaveBeenCalledTimes(changesBeforeEscape);
  expect(onChange).toHaveBeenLastCalledWith("SELECT * FROM ord");
  await expect.element(editor).toBeFocused();

  // Press directly on page.keyboard without refocusing the locator to prove
  // Escape preserved real Chromium focus inside the editor.
  await pressNativeKey("e");
  await pressNativeKey("r");
  await pressNativeKey("s");
  await pressNativeKey(";");
  await expect.element(editor).toHaveText("SELECT * FROM orders;");
  expect(onChange).toHaveBeenLastCalledWith("SELECT * FROM orders;");
});

test("tab and Shift+Tab indent and unindent when no completion is open", async () => {
  const { editor, onChange } = await renderEditor({ schema: {} });

  await typeNativeSql(editor, "SELECT 1;");
  await expect.element(page.getByRole("listbox")).toBeDetached();

  await pressNativeKey("Tab");
  await rs.waitFor(() => {
    expect(onChange).toHaveBeenLastCalledWith("  SELECT 1;");
  });
  await expect.element(editor).toBeFocused();

  await pressNativeKey("Shift+Tab");
  await rs.waitFor(() => {
    expect(onChange).toHaveBeenLastCalledWith("SELECT 1;");
  });
  await expect.element(editor).toBeFocused();
});

test("escape then tab moves focus out of the editor after any completion is dismissed", async () => {
  const { afterButton, editor, onChange } = await renderEditor({
    includeNextControl: true,
  });

  await typeNativeSql(editor, "SELECT * FROM ord");
  await expect
    .element(page.getByRole("option", { name: "orders", exact: true }))
    .toHaveAttribute("aria-selected", "true");

  // First Escape closes completion; Tab after that still indents inside the editor.
  await pressNativeKey("Escape");
  await expect.element(page.getByRole("listbox")).toBeDetached();
  await pressNativeKey("Tab");
  await rs.waitFor(() => {
    expect(onChange).toHaveBeenLastCalledWith("  SELECT * FROM ord");
  });
  await expect.element(editor).toBeFocused();

  // Escape with no completion open activates CodeMirror's temporary tab-focus mode
  // so Tab moves keyboard focus to the following control (WCAG 2.1.2).
  await pressNativeKey("Escape");
  await pressNativeKey("Tab");
  await expect.element(afterButton).toBeFocused();
});

test.each([
  {
    callbackName: "onRunCurrent" as const,
    shortcutId: "editor.run" as const,
  },
  {
    callbackName: "onRunAll" as const,
    shortcutId: "editor.run-all" as const,
  },
])(
  "$shortcutId closes open completion and invokes $callbackName without editing SQL",
  async ({ callbackName, shortcutId }) => {
    const shortcut = playwrightShortcutForRegistryId(shortcutId);
    const { editor, onChange, onFormat, onRunAll, onRunCurrent } =
      await renderEditor();

    await typeNativeSql(editor, "SELECT * FROM ord");
    await expect
      .element(page.getByRole("option", { name: "orders", exact: true }))
      .toHaveAttribute("aria-selected", "true");

    const changesBeforeRun = onChange.mock.calls.length;
    await pressNativeKey(shortcut);

    const targetCallback =
      callbackName === "onRunCurrent" ? onRunCurrent : onRunAll;
    const otherRunCallback =
      callbackName === "onRunCurrent" ? onRunAll : onRunCurrent;
    await rs.waitFor(() => {
      expect(targetCallback).toHaveBeenCalledTimes(1);
    });
    expect(otherRunCallback).not.toHaveBeenCalled();
    expect(onFormat).not.toHaveBeenCalled();
    await expect.element(page.getByRole("listbox")).toBeDetached();
    expect(onChange).toHaveBeenCalledTimes(changesBeforeRun);
    expect(onChange).toHaveBeenLastCalledWith("SELECT * FROM ord");
    await expect.element(editor).toBeFocused();
  }
);

test("editor.format shortcut invokes onFormat without inserting text", async () => {
  const shortcut = playwrightShortcutForRegistryId("editor.format");
  const { editor, onChange, onFormat, onRunAll, onRunCurrent } =
    await renderEditor({ schema: {} });

  await typeNativeSql(editor, "SELECT 1;");
  const changesBeforeFormat = onChange.mock.calls.length;
  await pressNativeKey(shortcut);

  await rs.waitFor(() => {
    expect(onFormat).toHaveBeenCalledTimes(1);
  });
  expect(onRunCurrent).not.toHaveBeenCalled();
  expect(onRunAll).not.toHaveBeenCalled();
  expect(onChange).toHaveBeenCalledTimes(changesBeforeFormat);
  expect(onChange).toHaveBeenLastCalledWith("SELECT 1;");
  await expect.element(editor).toBeFocused();
});
