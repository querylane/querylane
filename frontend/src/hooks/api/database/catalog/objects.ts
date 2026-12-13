import {
  type Table,
  Table_TableType,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import {
  type View,
  View_ViewType,
} from "@/protogen/querylane/console/v1alpha1/view_pb";
import type { CatalogObject } from "./model";

export function tableToObject(table: Table, schemaId: string) {
  return {
    comment: table.comment,
    isMaterialized: false,
    isPopulated: true,
    isSystem: table.isSystemTable,
    kind: "table",
    lastDdlTime: table.lastDdlTime,
    name: table.name,
    objectId: table.displayName,
    owner: table.owner,
    rowCount: table.rowCount,
    schemaId,
    sizeBytes: table.sizeBytes,
    tableType: table.tableType,
  } satisfies CatalogObject;
}

export function viewToObject(view: View, schemaId: string) {
  return {
    comment: view.comment,
    isMaterialized: view.viewType === View_ViewType.MATERIALIZED,
    isPopulated: view.isPopulated,
    isSystem: view.isSystemView,
    kind: "view",
    lastDdlTime: view.lastDdlTime,
    name: view.name,
    objectId: view.displayName,
    owner: view.owner,
    rowCount: view.rowCount,
    schemaId,
    sizeBytes: view.sizeBytes,
    tableType: Table_TableType.UNSPECIFIED,
  } satisfies CatalogObject;
}
