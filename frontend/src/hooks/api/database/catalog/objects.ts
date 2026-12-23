import type { Table } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { Table_TableType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { View_ViewType } from "@/protogen/querylane/console/v1alpha1/view_pb";
import type { CatalogObject } from "./model";

export const tableToObject = (table: Table, schemaId: string) =>
  ({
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
  }) satisfies CatalogObject;

export const viewToObject = (view: View, schemaId: string) =>
  ({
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
  }) satisfies CatalogObject;
