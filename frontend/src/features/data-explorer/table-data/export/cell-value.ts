import type { TableCell } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

type RawCellValue =
  | { kind: "bool"; value: boolean }
  | { kind: "null" }
  | { kind: "number"; text: string }
  | { kind: "text"; text: string };

const BYTE_HEX_WIDTH = 2;

const HEX_RADIX = 16;

function bytesToPostgresHex(bytes: Uint8Array) {
  let hex = "";

  for (const byte of bytes) {
    hex += byte.toString(HEX_RADIX).padStart(BYTE_HEX_WIDTH, "0");
  }

  return `\\x${hex}`;
}

function rawCellValue(cell: TableCell | undefined) {
  const kind = cell?.value?.kind;

  if (!kind || kind.case === "nullValue") {
    return { kind: "null" } satisfies RawCellValue;
  }

  switch (kind.case) {
    case "boolValue":
      return { kind: "bool", value: kind.value } satisfies RawCellValue;
    case "bytesValue":
      return {
        kind: "text",
        text: bytesToPostgresHex(kind.value),
      } satisfies RawCellValue;
    case "doubleValue":
      return {
        kind: "number",
        text: String(kind.value),
      } satisfies RawCellValue;
    case "int64Value":
      return {
        kind: "number",
        text: kind.value.toString(),
      } satisfies RawCellValue;
    case "numericValue":
      return { kind: "number", text: kind.value ?? "" } satisfies RawCellValue;
    case "jsonValue":
      return { kind: "text", text: kind.value ?? "" } satisfies RawCellValue;
    case "timestampValue":
      return { kind: "text", text: kind.value ?? "" } satisfies RawCellValue;
    case "stringValue":
      return { kind: "text", text: kind.value } satisfies RawCellValue;
    case undefined:
    default:
      return { kind: "text", text: kind.value ?? "" } satisfies RawCellValue;
  }
}

function rawCellText(value: RawCellValue) {
  switch (value.kind) {
    case "null":
      return "";
    case "bool":
      return value.value ? "true" : "false";
    case "number":
    case "text":
    default:
      return value.text;
  }
}

function formatCellForClipboard(cell: TableCell | undefined) {
  return rawCellText(rawCellValue(cell));
}

export { formatCellForClipboard, rawCellText, rawCellValue };
