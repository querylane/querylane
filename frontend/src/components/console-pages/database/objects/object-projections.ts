import type {
  OtherDatabaseObject,
  OtherObjectCategory,
} from "@/components/console-pages/database/objects/database-object-categories";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  TableResultRow,
  TableValue,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

type QueryRow = Record<string, string>;

function tableValueToText(value: TableValue | undefined) {
  const kind = value?.kind;

  if (!kind || kind.case === undefined || kind.case === "nullValue") {
    return "";
  }

  switch (kind.case) {
    case "boolValue":
      return kind.value ? "true" : "false";
    case "bytesValue":
      return "";
    case "doubleValue":
      return String(kind.value);
    case "int64Value":
      return kind.value.toString();
    case "jsonValue":
      return kind.value;
    case "numericValue":
      return kind.value;
    case "stringValue":
      return kind.value;
    case "timestampValue":
      return kind.value;
    default:
      return assertNeverTableValueKind(kind);
  }
}

function assertNeverTableValueKind(_kind: never): never {
  throw new Error("Unexpected table value kind");
}

function rowToRecord(columns: string[], row: TableResultRow) {
  const record: QueryRow = {};

  for (const [index, cell] of row.values.entries()) {
    const column = columns[index];

    if (!isNonEmptyString(column)) {
      continue;
    }

    record[column] = tableValueToText(cell.value);
  }

  return record;
}

function queryRowToObject(row: QueryRow) {
  const { category } = row;

  if (!isOtherDatabaseObjectCategory(category)) {
    return null;
  }

  return {
    badge: row["badge"] ?? "",
    category,
    detail: row["detail"] ?? "",
    name: row["name"] ?? "",
    sortKey: row["sort_key"] ?? row["name"] ?? "",
    status: parseObjectStatus(row["status"]),
    summary: row["summary"] ?? "",
  } satisfies OtherDatabaseObject | null;
}

function parseObjectStatus(status: string | undefined) {
  switch (status) {
    case "failed":
    case "ok":
    case "warning":
      return status;
    case "":
    case undefined:
      return undefined;
    default:
      return "warning";
  }
}

function isOtherDatabaseObjectCategory(
  category: string | undefined
): category is OtherObjectCategory {
  return (
    category === "routines" ||
    category === "sequences" ||
    category === "types" ||
    category === "collations" ||
    category === "fdwServers" ||
    category === "replication" ||
    category === "eventTriggers" ||
    category === "cronJobs"
  );
}

export type { QueryRow };

export { queryRowToObject, rowToRecord, tableValueToText };
