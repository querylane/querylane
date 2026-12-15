import type {
  OtherDatabaseObject,
  OtherObjectCategory,
} from "@/components/console-pages/database/objects/database-object-categories";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  TableResultRow,
  TableValue,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

type QueryRow = Record<string, string | undefined>;

const tableValueToText = (value: TableValue | undefined) => {
  const kind = value?.kind;

  if (!kind || kind.case === undefined || kind.case === "nullValue") {
    return "";
  }

  switch (kind.case) {
    case "boolValue": {
      return kind.value ? "true" : "false";
    }
    case "bytesValue": {
      return "";
    }
    case "doubleValue": {
      return String(kind.value);
    }
    case "int64Value": {
      return kind.value.toString();
    }
    case "jsonValue": {
      return kind.value;
    }
    case "numericValue": {
      return kind.value;
    }
    case "stringValue": {
      return kind.value;
    }
    case "timestampValue": {
      return kind.value;
    }
    default: {
      return assertNeverTableValueKind(kind);
    }
  }
};

const assertNeverTableValueKind = (_kind: never): never => {
  throw new Error("Unexpected table value kind");
};

const rowToRecord = (columns: string[], row: TableResultRow) => {
  const record: QueryRow = {};

  for (const [index, cell] of row.values.entries()) {
    const column = columns[index];

    if (!isNonEmptyString(column)) {
      continue;
    }

    record[column] = tableValueToText(cell.value);
  }

  return record;
};

const queryRowToObject = (row: QueryRow) => {
  const {
    badge = "",
    category,
    detail = "",
    name = "",
    sort_key: sortKey = name,
    status,
    summary = "",
  } = row;

  if (!isOtherDatabaseObjectCategory(category)) {
    return null;
  }

  return {
    badge,
    category,
    detail,
    name,
    sortKey,
    status: parseObjectStatus(status),
    summary,
  } satisfies OtherDatabaseObject | null;
};

const parseObjectStatus = (status: string | undefined) => {
  switch (status) {
    case "failed":
    case "ok":
    case "warning": {
      return status;
    }
    case "":
    case undefined: {
      return status === "" ? undefined : status;
    }
    default: {
      return "warning";
    }
  }
};

const isOtherDatabaseObjectCategory = (
  category: string | undefined
): category is OtherObjectCategory =>
  category === "routines" ||
  category === "sequences" ||
  category === "types" ||
  category === "collations" ||
  category === "fdwServers" ||
  category === "replication" ||
  category === "eventTriggers" ||
  category === "cronJobs";

export type { QueryRow };

export { queryRowToObject, rowToRecord, tableValueToText };
