import { Table_TableType } from "@/protogen/querylane/console/v1alpha1/table_pb";

interface CatalogObjectKindRow {
  isMaterialized: boolean;
  kind: "table" | "view";
  tableType?: Table_TableType | undefined;
}

const catalogObjectKindValue = (object: CatalogObjectKindRow) => {
  if (object.kind === "view") {
    return object.isMaterialized ? "materialized-view" : "view";
  }

  switch (object.tableType) {
    case Table_TableType.TEMPORARY: {
      return "temporary-table";
    }
    case Table_TableType.EXTERNAL: {
      return "external-table";
    }
    case Table_TableType.PARTITIONED: {
      return "partitioned-table";
    }
    case Table_TableType.BASE_TABLE:
    case Table_TableType.UNSPECIFIED:
    case undefined: {
      return "table";
    }
    default: {
      return object.tableType satisfies never;
    }
  }
};

export type { CatalogObjectKindRow };

export { catalogObjectKindValue };
