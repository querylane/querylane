import type { TypeDisplayMeta } from "./postgres-type-display";

const STATIC_TYPE_META: Record<string, TypeDisplayMeta> = {
  array: {
    badges: ["array"],
    category: "Array",
    summary: "List of values; element type depends on the column definition.",
  },
  bit: {
    badges: ["fixed length"],
    category: "Bit string",
    summary: "Fixed-length bit string.",
  },
  "bit varying": {
    badges: ["variable length"],
    category: "Bit string",
    summary: "Variable-length bit string.",
  },
  bool: {
    badges: ["true/false"],
    category: "Boolean",
    summary: "Logical true or false value.",
  },
  boolean: {
    badges: ["true/false"],
    category: "Boolean",
    summary: "Logical true or false value.",
  },
  bytea: {
    badges: ["byte array"],
    category: "Binary",
    summary: "Raw binary data.",
  },
  date: {
    badges: ["4 bytes"],
    category: "Date",
    summary: "Calendar date without a time of day.",
  },
  decimal: {
    badges: ["exact", "variable precision"],
    category: "Decimal",
    summary: "Exact decimal with selectable precision and scale.",
  },
  "double precision": {
    badges: ["64-bit", "8 bytes", "approximate"],
    category: "Float",
    summary: "Double precision approximate floating-point number.",
  },
  float: {
    badges: ["64-bit", "8 bytes", "approximate"],
    category: "Float",
    summary: "Double precision approximate floating-point number.",
  },
  float4: {
    badges: ["32-bit", "4 bytes", "approximate"],
    category: "Float",
    summary: "Single precision approximate floating-point number.",
  },
  float8: {
    badges: ["64-bit", "8 bytes", "approximate"],
    category: "Float",
    summary: "Double precision approximate floating-point number.",
  },
  interval: {
    badges: ["16 bytes", "duration"],
    category: "Interval",
    summary: "Time span or duration value.",
  },
  json: {
    badges: ["text JSON"],
    category: "JSON",
    summary: "Textual JSON document stored as input text.",
  },
  jsonb: {
    badges: ["binary JSON", "decomposed"],
    category: "JSON",
    summary: "Decomposed binary JSON document.",
  },
  jsonpath: {
    badges: ["SQL/JSON"],
    category: "JSON path",
    summary: "SQL/JSON path expression.",
  },
  money: {
    badges: ["currency"],
    category: "Money",
    summary: "Currency amount; formatting depends on locale settings.",
  },
  name: {
    badges: ["identifier"],
    category: "Identifier",
    summary: "PostgreSQL internal identifier name.",
  },
  numeric: {
    badges: ["exact", "variable precision"],
    category: "Decimal",
    summary: "Exact decimal with selectable precision and scale.",
  },
  pg_lsn: {
    badges: ["WAL"],
    category: "Log sequence",
    summary: "PostgreSQL write-ahead log sequence number.",
  },
  pg_snapshot: {
    badges: ["transaction IDs"],
    category: "Snapshot",
    summary: "PostgreSQL transaction ID snapshot value.",
  },
  real: {
    badges: ["32-bit", "4 bytes", "approximate"],
    category: "Float",
    summary: "Single precision approximate floating-point number.",
  },
  text: {
    badges: ["variable length"],
    category: "Text",
    summary: "Unlimited variable-length character string.",
  },
  time: {
    badges: ["8 bytes", "no time zone"],
    category: "Time",
    summary: "Time of day without date or time zone.",
  },
  "time with time zone": {
    badges: ["timetz", "12 bytes"],
    category: "Time",
    summary: "Time of day with a stored UTC offset.",
  },
  "time without time zone": {
    badges: ["8 bytes", "no time zone"],
    category: "Time",
    summary: "Time of day without date or time zone.",
  },
  timestamp: {
    badges: ["8 bytes", "no time zone"],
    category: "Timestamp",
    summary: "Date and time without time zone conversion.",
  },
  "timestamp with time zone": {
    badges: ["timestamptz", "8 bytes"],
    category: "Timestamp",
    summary:
      "UTC-normalized instant; displayed in the current session time zone.",
  },
  "timestamp without time zone": {
    badges: ["8 bytes", "no time zone"],
    category: "Timestamp",
    summary: "Date and time without time zone conversion.",
  },
  timestamptz: {
    badges: ["timestamptz", "8 bytes"],
    category: "Timestamp",
    summary:
      "UTC-normalized instant; displayed in the current session time zone.",
  },
  timetz: {
    badges: ["timetz", "12 bytes"],
    category: "Time",
    summary: "Time of day with a stored UTC offset.",
  },
  tsquery: {
    badges: ["full-text"],
    category: "Search",
    summary: "Full-text search query.",
  },
  tsvector: {
    badges: ["full-text"],
    category: "Search",
    summary: "Full-text search document vector.",
  },
  txid_snapshot: {
    badges: ["transaction IDs"],
    category: "Snapshot",
    summary: "PostgreSQL transaction ID snapshot value.",
  },
  uuid: {
    badges: ["128-bit"],
    category: "UUID",
    summary: "Universally unique identifier.",
  },
  varbit: {
    badges: ["variable length"],
    category: "Bit string",
    summary: "Variable-length bit string.",
  },
  xml: {
    badges: ["XML"],
    category: "XML",
    summary: "XML document value.",
  },
};

export { STATIC_TYPE_META };
