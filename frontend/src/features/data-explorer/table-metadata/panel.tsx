import { ColumnsTab } from "@/features/data-explorer/explorer-table-detail/column/columns-tab";
import { ConstraintsTab } from "@/features/data-explorer/explorer-table-detail/constraints-tab";
import { DefinitionTab } from "@/features/data-explorer/explorer-table-detail/definition/tab";
import { IndexesTab } from "@/features/data-explorer/explorer-table-detail/indexes-tab";
import type { TableKeyRow } from "@/features/data-explorer/explorer-table-detail/keys-model";
import { KeysTab } from "@/features/data-explorer/explorer-table-detail/keys-tab";
import { PartitionsTab } from "@/features/data-explorer/explorer-table-detail/partition/partitions-tab";
import { PoliciesTab } from "@/features/data-explorer/explorer-table-detail/policy/policies-tab";
import { TriggersTab } from "@/features/data-explorer/explorer-table-detail/triggers-tab";
import type { Table as TableProto } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { Table_TableType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { useTableMetadata } from "./queries";

type TableMetadata = ReturnType<typeof useTableMetadata>;

export const TableMetadataPanel = ({
  databaseId,
  instanceId,
  keyRows,
  metadata,
  schemaName,
  tab,
  table,
  tableName,
}: {
  databaseId: string;
  instanceId: string;
  keyRows: TableKeyRow[] | undefined;
  metadata: TableMetadata;
  schemaName: string;
  tab: keyof TableMetadata;
  table: TableProto | undefined;
  tableName: string;
}) => {
  switch (tab) {
    case "columns": {
      return <ColumnsTab {...metadata.columns} />;
    }
    case "keys": {
      return <KeysTab {...metadata.keys} rows={keyRows} />;
    }
    case "partitions": {
      return <PartitionsTab {...metadata.partitions} />;
    }
    case "indexes": {
      return (
        <IndexesTab
          {...metadata.indexes}
          schemaName={schemaName}
          table={table}
          tableName={tableName}
        />
      );
    }
    case "constraints": {
      return (
        <ConstraintsTab
          {...metadata.constraints}
          databaseId={databaseId}
          instanceId={instanceId}
        />
      );
    }
    case "policies": {
      return <PoliciesTab {...metadata.policies} />;
    }
    case "triggers": {
      return (
        <TriggersTab
          {...metadata.triggers}
          schemaName={schemaName}
          tableName={tableName}
        />
      );
    }
    case "definition": {
      return (
        <DefinitionTab
          {...metadata.definition}
          databaseId={databaseId}
          schemaName={schemaName}
          tableComment={table?.comment ?? ""}
          tableName={tableName}
          tableType={table?.tableType ?? Table_TableType.UNSPECIFIED}
        />
      );
    }
    default: {
      return tab satisfies never;
    }
  }
};
