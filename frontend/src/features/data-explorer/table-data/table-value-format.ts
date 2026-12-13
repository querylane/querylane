import { format, parseISO } from "date-fns";
import { formatBytes } from "@/lib/resources/format";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";

type FormattedCellKind =
  | "null"
  | "array"
  | "bool"
  | "number"
  | "json"
  | "bytes"
  | "timestamp"
  | "date"
  | "text";

interface FormattedCell {
  display: string;
  isNull: boolean;
  isTruncated: boolean;
  kind: FormattedCellKind;
  timezoneLabel?: string | undefined;
}

const NULL_DISPLAY = "NULL";
const TIMESTAMP_FORMAT = "yyyy-MM-dd HH:mm:ss";
const MAX_FRACTION_DIGITS = 6;
const DATE_PART_PATTERN = /^(?<capture1>\d{4}-\d{2}-\d{2})(?:$|[T ])/u;

const RFC3339_PARTS_PATTERN =
  /^(?<capture1>\d{4}-\d{2}-\d{2})[T ](?<capture2>\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:\s*(?<capture3>Z|[+-]\d{2}(?::?\d{2})?))?$/iu;

const TIME_PARTS_PATTERN =
  /^(?<capture1>\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?:\s*(?<capture2>Z|[+-]\d{2}(?::?\d{2})?))?$/iu;

const TIMEZONE_OFFSET_PATTERN =
  /^(?<capture1>[+-])(?<capture2>\d{2})(?::?(?<capture3>\d{2}))?$/u;

function formatTimezoneLabel(offset: string | undefined) {
  if (!isNonEmptyString(offset)) {
    return undefined;
  }

  const normalized = offset.toUpperCase();

  if (normalized === "Z") {
    return "UTC";
  }

  const match = TIMEZONE_OFFSET_PATTERN.exec(normalized);

  if (!match) {
    return undefined;
  }

  const [, sign, hours, minutes = "00"] = match;

  if (sign === undefined || hours === undefined) {
    return undefined;
  }

  const normalizedOffset = `${sign}${hours}:${minutes}`;

  if (normalizedOffset === "+00:00" || normalizedOffset === "-00:00") {
    return "UTC";
  }

  return `UTC${normalizedOffset}`;
}

function formatTimestamp(raw: string) {
  if (!raw) {
    return { display: "" } satisfies {
      display: string;
      timezoneLabel?: string | undefined;
    };
  }

  const parts = RFC3339_PARTS_PATTERN.exec(raw);

  if (
    isNonEmptyString(parts?.[1]) &&
    typeof parts[2] === "string" &&
    parts[2].length > 0
  ) {
    const timezoneLabel = formatTimezoneLabel(parts[3]);

    return {
      display: `${parts[1]} ${parts[2]}`,
      timezoneLabel,
    } satisfies {
      display: string;
      timezoneLabel?: string | undefined;
    };
  }

  try {
    return { display: format(parseISO(raw), TIMESTAMP_FORMAT) } satisfies {
      display: string;
      timezoneLabel?: string | undefined;
    };
  } catch {
    return { display: raw } satisfies {
      display: string;
      timezoneLabel?: string | undefined;
    };
  }
}

function formatTime(raw: string) {
  const parts = TIME_PARTS_PATTERN.exec(raw);

  if (!isNonEmptyString(parts?.[1])) {
    return { display: raw } satisfies {
      display: string;
      timezoneLabel?: string | undefined;
    };
  }

  return {
    display: parts[1],
    timezoneLabel: formatTimezoneLabel(parts[2]),
  } satisfies {
    display: string;
    timezoneLabel?: string | undefined;
  };
}

function columnHasTimezone(rawType: string) {
  const normalized = rawType.trim().toLowerCase();

  return (
    normalized.startsWith("timestamptz") ||
    normalized.startsWith("timetz") ||
    normalized.includes(" with time zone")
  );
}

function formatNumber(value: number) {
  if (Number.isInteger(value)) {
    return value.toString();
  }

  return value.toLocaleString(undefined, {
    maximumFractionDigits: MAX_FRACTION_DIGITS,
  });
}

function createFormattedCell({
  display,
  isTruncated,
  kind,
  timezoneLabel,
}: {
  display: string;
  isTruncated: boolean;
  kind: FormattedCellKind;
  timezoneLabel?: string | undefined;
}) {
  return {
    display,
    isNull: false,
    isTruncated,
    kind,
    timezoneLabel,
  } satisfies FormattedCell;
}

function createNullCell() {
  return {
    display: NULL_DISPLAY,
    isNull: true,
    isTruncated: false,
    kind: "null",
  } satisfies FormattedCell;
}

function formatBytesCell(cell: TableCell, value: unknown) {
  const length = value instanceof Uint8Array ? value.length : 0;
  const fullSize = cell.fullSizeBytes;
  const bytes = fullSize > 0n ? Number(fullSize) : length;

  return createFormattedCell({
    display: `‹${formatBytes(bytes)}›`,
    isTruncated: cell.truncated,
    kind: "bytes",
  });
}

function formatTimestampCell(
  column: TableResultColumn,
  rawValue: unknown,
  truncated: boolean
) {
  const raw = typeof rawValue === "string" ? rawValue : "";
  let temporal = formatTimestamp(raw);

  if (column.dataType === DataType.DATE) {
    temporal = { display: DATE_PART_PATTERN.exec(raw)?.[1] ?? raw };
  } else if (column.dataType === DataType.TIME) {
    temporal = formatTime(raw);
  }

  const timezoneLabel = columnHasTimezone(column.rawType)
    ? temporal.timezoneLabel
    : undefined;

  const display = isNonEmptyString(timezoneLabel)
    ? `${temporal.display} ${timezoneLabel}`
    : temporal.display;

  return createFormattedCell({
    display,
    isTruncated: truncated,
    kind: column.dataType === DataType.DATE ? "date" : "timestamp",
    timezoneLabel,
  });
}

function formatStringCell(
  column: TableResultColumn,
  rawValue: unknown,
  truncated: boolean
) {
  if (column.dataType !== DataType.ARRAY) {
    return null;
  }

  return createFormattedCell({
    display: typeof rawValue === "string" ? rawValue : "",
    isTruncated: truncated,
    kind: "array",
  });
}

function formatExtendedKnownValueCell({
  caseName,
  column,
  truncated,
  value,
}: {
  caseName: string;
  column: TableResultColumn;
  truncated: boolean;
  value: unknown;
}) {
  switch (caseName) {
    case "jsonValue":
      return createFormattedCell({
        display: typeof value === "string" ? value : "",
        isTruncated: truncated,
        kind: "json",
      });
    case "timestampValue":
      return formatTimestampCell(column, value, truncated);
    case "stringValue":
      return formatStringCell(column, value, truncated);
    default:
      return null;
  }
}

function formatBooleanValue(value: unknown) {
  return createFormattedCell({
    display: value === true ? "true" : "false",
    isTruncated: false,
    kind: "bool",
  });
}

function formatDoubleValue(value: unknown) {
  return createFormattedCell({
    display: typeof value === "number" ? formatNumber(value) : String(value),
    isTruncated: false,
    kind: "number",
  });
}

function formatIntegerValue(value: unknown) {
  return createFormattedCell({
    display: typeof value === "bigint" ? value.toString() : String(value),
    isTruncated: false,
    kind: "number",
  });
}

function formatKnownValueCell(cell: TableCell, column: TableResultColumn) {
  const kind = cell.value?.kind;

  if (!kind || kind.case === "nullValue") {
    return null;
  }

  const { value } = kind;
  const { truncated } = cell;

  switch (kind.case) {
    case "boolValue":
      return formatBooleanValue(value);
    case "bytesValue":
      return formatBytesCell(cell, value);
    case "doubleValue":
      return formatDoubleValue(value);
    case "int64Value":
      return formatIntegerValue(value);
    case "numericValue":
      return createFormattedCell({
        display: typeof value === "string" ? value : "",
        isTruncated: truncated,
        kind: "number",
      });
    case undefined:
    case "jsonValue":
    case "stringValue":
    case "timestampValue":
    default:
      return formatExtendedKnownValueCell({
        caseName: kind.case ?? "",
        column,
        truncated,
        value,
      });
  }
}

function formatTableCell(
  cell: TableCell | undefined,
  column: TableResultColumn
) {
  const kindCase = cell?.value?.kind.case;

  if (!cell || kindCase === undefined || kindCase === "nullValue") {
    return createNullCell();
  }

  return (
    formatKnownValueCell(cell, column) ??
    createFormattedCell({
      display: String(cell.value?.kind.value ?? ""),
      isTruncated: cell.truncated,
      kind: "text",
    })
  );
}

export type { FormattedCell };

export { formatTableCell };
