interface CellSelectionClipboardValue {
  neutralizeFormula: boolean;
  text: string;
}

type CellSelectionClipboardField = string | CellSelectionClipboardValue;

const CLIPBOARD_FORMULA_PREFIX_PATTERN = /^\s*[=+@-]/u;

const CLIPBOARD_QUOTE_REQUIRED_PATTERN = /[\t\n\r"]/u;

function escapeClipboardField(field: CellSelectionClipboardField) {
  const { neutralizeFormula, text } =
    typeof field === "string"
      ? { neutralizeFormula: true, text: field }
      : field;

  const formulaSafeValue =
    neutralizeFormula && CLIPBOARD_FORMULA_PREFIX_PATTERN.test(text)
      ? `'${text}`
      : text;

  if (CLIPBOARD_QUOTE_REQUIRED_PATTERN.test(formulaSafeValue)) {
    return `"${formulaSafeValue.replaceAll('"', '""')}"`;
  }

  return formulaSafeValue;
}

function formatCellSelectionForClipboard(
  blocks: readonly (readonly (readonly CellSelectionClipboardField[])[])[]
) {
  return blocks
    .map((rows) =>
      rows
        .map((row) =>
          row.map((value) => escapeClipboardField(value)).join("\t")
        )
        .join("\n")
    )
    .join("\n\n");
}

export type { CellSelectionClipboardField, CellSelectionClipboardValue };

export { formatCellSelectionForClipboard };
