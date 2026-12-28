import { isNonEmptyString } from "@/lib/value-guards";
import type { Column } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { STATIC_TYPE_META } from "./builtin-types";

interface PostgresTypeDisplay {
  badges: string[];
  category: string;
  displayType: string;
  summary: string;
}

type ColumnTypeInput = Pick<
  Column,
  "characterMaximumLength" | "dataType" | "rawType"
>;

const INTEGER_META: Record<
  string,
  { bits: string; bytes: string; serial?: boolean | undefined; summary: string }
> = {
  bigint: {
    bits: "64-bit",
    bytes: "8 bytes",
    summary: "Large-range signed whole number.",
  },
  bigserial: {
    bits: "64-bit",
    bytes: "8 bytes",
    serial: true,
    summary: "Sequence-backed large-range integer shorthand.",
  },
  int: {
    bits: "32-bit",
    bytes: "4 bytes",
    summary: "Typical signed whole number.",
  },
  int2: {
    bits: "16-bit",
    bytes: "2 bytes",
    summary: "Small-range signed whole number.",
  },
  int4: {
    bits: "32-bit",
    bytes: "4 bytes",
    summary: "Typical signed whole number.",
  },
  int8: {
    bits: "64-bit",
    bytes: "8 bytes",
    summary: "Large-range signed whole number.",
  },
  integer: {
    bits: "32-bit",
    bytes: "4 bytes",
    summary: "Typical signed whole number.",
  },
  oid8: {
    bits: "64-bit",
    bytes: "8 bytes",
    summary: "Unsigned 64-bit whole number.",
  },
  serial: {
    bits: "32-bit",
    bytes: "4 bytes",
    serial: true,
    summary: "Sequence-backed integer shorthand.",
  },
  serial2: {
    bits: "16-bit",
    bytes: "2 bytes",
    serial: true,
    summary: "Sequence-backed small integer shorthand.",
  },
  serial4: {
    bits: "32-bit",
    bytes: "4 bytes",
    serial: true,
    summary: "Sequence-backed integer shorthand.",
  },
  serial8: {
    bits: "64-bit",
    bytes: "8 bytes",
    serial: true,
    summary: "Sequence-backed large-range integer shorthand.",
  },
  smallint: {
    bits: "16-bit",
    bytes: "2 bytes",
    summary: "Small-range signed whole number.",
  },
  smallserial: {
    bits: "16-bit",
    bytes: "2 bytes",
    serial: true,
    summary: "Sequence-backed small integer shorthand.",
  },
};

const ARRAY_TYPE_PATTERN = /^(?<capture1>.+)\[\]$/u;

const LENGTH_PATTERN = /\(\s*(?<capture1>\d+)\s*\)/u;

const TYPE_MODIFIER_PATTERN = /\s*\(\s*-?\d+(?:\s*,\s*-?\d+)?\s*\)/gu;

const WHITESPACE_PATTERN = /\s+/gu;

const FIXED_CHARACTER_TYPES = new Set(["bpchar", "char", "character"]);

const VARIABLE_CHARACTER_TYPES = new Set(["varchar", "character varying"]);

const SPATIAL_TYPES = new Set([
  "box",
  "circle",
  "geography",
  "geometry",
  "line",
  "lseg",
  "path",
  "point",
  "polygon",
]);

const NETWORK_TYPES = new Set(["cidr", "inet", "macaddr", "macaddr8"]);

const OBJECT_ID_TYPES = new Set([
  "oid",
  "regclass",
  "regcollation",
  "regconfig",
  "regdatabase",
  "regdictionary",
  "regnamespace",
  "regoper",
  "regoperator",
  "regproc",
  "regprocedure",
  "regrole",
  "regtype",
]);

const RANGE_TYPES = new Set([
  "daterange",
  "datemultirange",
  "int4multirange",
  "int4range",
  "int8multirange",
  "int8range",
  "nummultirange",
  "numrange",
  "tsmultirange",
  "tsrange",
  "tstzmultirange",
  "tstzrange",
]);

type TypeDisplayMeta = Omit<PostgresTypeDisplay, "badges" | "displayType"> & {
  badges?: readonly string[] | undefined;
  displayType?: string | undefined;
};

const uniqueBadges = (badges: readonly string[]) =>
  [...new Set(badges.filter(Boolean))] satisfies string[];

const normalizeRawType = (rawType: string) =>
  rawType
    .trim()
    .toLowerCase()
    .replaceAll(WHITESPACE_PATTERN, " ")
    .replaceAll(TYPE_MODIFIER_PATTERN, "");

const parseTypeLength = (rawType: string, characterMaximumLength: number) => {
  if (characterMaximumLength > 0) {
    return characterMaximumLength;
  }

  const match = LENGTH_PATTERN.exec(rawType);

  if (!isNonEmptyString(match?.[1])) {
    return 0;
  }

  return Number(match[1]);
};

const withDisplay = (column: ColumnTypeInput, meta: TypeDisplayMeta) =>
  ({
    badges: uniqueBadges(meta.badges ?? []),
    category: meta.category,
    displayType: meta.displayType ?? (column.rawType || "unknown"),
    summary: meta.summary,
  }) satisfies PostgresTypeDisplay;

const fallbackTypeDisplay = (column: ColumnTypeInput) => {
  switch (column.dataType) {
    case DataType.ARRAY: {
      return withDisplay(column, {
        badges: ["array"],
        category: "Array",
        summary:
          "List of values; element type is not available in this catalog row.",
      });
    }
    case DataType.BINARY: {
      return withDisplay(column, {
        badges: ["byte array"],
        category: "Binary",
        summary: "Raw binary data stored as bytea.",
      });
    }
    case DataType.BOOLEAN: {
      return withDisplay(column, {
        badges: ["true/false"],
        category: "Boolean",
        summary: "Logical true or false value.",
      });
    }
    case DataType.DATE: {
      return withDisplay(column, {
        badges: ["4 bytes"],
        category: "Date",
        summary: "Calendar date without a time of day.",
      });
    }
    case DataType.FLOAT: {
      return withDisplay(column, {
        badges: ["numeric"],
        category: "Number",
        summary:
          "Numeric value. Exactness depends on the PostgreSQL type name.",
      });
    }
    case DataType.GEOMETRY: {
      return withDisplay(column, {
        badges: ["spatial"],
        category: "Spatial",
        summary: "Spatial or geometric value.",
      });
    }
    case DataType.INTEGER: {
      return withDisplay(column, {
        badges: ["integer"],
        category: "Integer",
        summary: "Signed whole number.",
      });
    }
    case DataType.JSON: {
      return withDisplay(column, {
        badges: ["JSON"],
        category: "JSON",
        summary: "JSON document value.",
      });
    }
    case DataType.STRING: {
      return withDisplay(column, {
        badges: ["text"],
        category: "Text",
        summary: "Character string value.",
      });
    }
    case DataType.TIME: {
      return withDisplay(column, {
        badges: ["time"],
        category: "Time",
        summary: "Time of day value.",
      });
    }
    case DataType.TIMESTAMP: {
      return withDisplay(column, {
        badges: ["timestamp"],
        category: "Timestamp",
        summary: "Date and time value.",
      });
    }
    case DataType.UNKNOWN: {
      return withDisplay(column, {
        badges: ["custom"],
        category: "Custom",
        summary:
          "Custom, domain, enum, extension, or unmapped PostgreSQL type.",
      });
    }
    case DataType.UNSPECIFIED: {
      return withDisplay(column, {
        category: "Unknown",
        summary: "PostgreSQL type metadata was not specified.",
      });
    }
    case DataType.UUID: {
      return withDisplay(column, {
        badges: ["128-bit"],
        category: "UUID",
        summary: "Universally unique identifier.",
      });
    }
    default: {
      return withDisplay(column, {
        category: "Unknown",
        summary: "PostgreSQL type metadata was not recognized by this client.",
      });
    }
  }
};

const describeArrayType = (column: ColumnTypeInput, normalized: string) => {
  const arrayMatch = ARRAY_TYPE_PATTERN.exec(normalized);

  return isNonEmptyString(arrayMatch?.[1])
    ? withDisplay(column, {
        badges: ["array", `${arrayMatch[1]} elements`],
        category: "Array",
        summary: "List of values of the same PostgreSQL element type.",
      })
    : undefined;
};

const describeIntegerType = (column: ColumnTypeInput, normalized: string) => {
  const integerMeta = INTEGER_META[normalized];

  return integerMeta
    ? withDisplay(column, {
        badges: [
          integerMeta.bits,
          integerMeta.bytes,
          integerMeta.serial === true ? "serial" : "integer",
        ],
        category: "Integer",
        summary: integerMeta.summary,
      })
    : undefined;
};

const describeCharacterType = (column: ColumnTypeInput, normalized: string) => {
  const length = parseTypeLength(column.rawType, column.characterMaximumLength);

  if (FIXED_CHARACTER_TYPES.has(normalized)) {
    return withDisplay(column, {
      badges: ["fixed length", length > 0 ? `${length} chars` : "padded"],
      category: "Text",
      summary: "Fixed-length, blank-padded character string.",
    });
  }

  return VARIABLE_CHARACTER_TYPES.has(normalized)
    ? withDisplay(column, {
        badges: [
          "variable length",
          length > 0 ? `limit ${length} chars` : "unbounded",
        ],
        category: "Text",
        summary: "Variable-length character string.",
      })
    : undefined;
};

const describeIntervalVariantType = (
  column: ColumnTypeInput,
  normalized: string
) =>
  normalized.startsWith("interval ")
    ? withDisplay(column, {
        badges: ["16 bytes", "duration"],
        category: "Interval",
        summary: "Time span or duration value with restricted stored fields.",
      })
    : undefined;

const describeNetworkType = (column: ColumnTypeInput, normalized: string) =>
  NETWORK_TYPES.has(normalized)
    ? withDisplay(column, {
        badges: ["address"],
        category: "Network",
        summary:
          "Network address value such as host, CIDR block, or MAC address.",
      })
    : undefined;

const describeObjectIdType = (column: ColumnTypeInput, normalized: string) => {
  const isInternalId = normalized === "xid" || normalized === "cid";

  return OBJECT_ID_TYPES.has(normalized) || isInternalId
    ? withDisplay(column, {
        badges: [isInternalId ? "system ID" : "system catalog"],
        category: "Object ID",
        summary: isInternalId
          ? "PostgreSQL internal transaction or command identifier."
          : "PostgreSQL system object identifier or alias type.",
      })
    : undefined;
};

const describeRangeType = (column: ColumnTypeInput, normalized: string) =>
  RANGE_TYPES.has(normalized)
    ? withDisplay(column, {
        badges: [normalized.includes("multirange") ? "multirange" : "range"],
        category: "Range",
        summary: "Range of scalar values with inclusive or exclusive bounds.",
      })
    : undefined;

const describeSpatialType = (column: ColumnTypeInput, normalized: string) =>
  SPATIAL_TYPES.has(normalized)
    ? withDisplay(column, {
        badges: [
          normalized === "geometry" || normalized === "geography"
            ? "PostGIS"
            : "geometric",
        ],
        category: "Spatial",
        summary: "Geometric or spatial value.",
      })
    : undefined;

const describePostgresType = (column: ColumnTypeInput) => {
  const normalized = normalizeRawType(column.rawType);

  return (
    describeArrayType(column, normalized) ??
    describeIntegerType(column, normalized) ??
    describeCharacterType(column, normalized) ??
    (STATIC_TYPE_META[normalized]
      ? withDisplay(column, STATIC_TYPE_META[normalized])
      : undefined) ??
    describeIntervalVariantType(column, normalized) ??
    describeNetworkType(column, normalized) ??
    describeObjectIdType(column, normalized) ??
    describeRangeType(column, normalized) ??
    describeSpatialType(column, normalized) ??
    fallbackTypeDisplay(column)
  );
};

export type { PostgresTypeDisplay, TypeDisplayMeta };

export { describePostgresType };
