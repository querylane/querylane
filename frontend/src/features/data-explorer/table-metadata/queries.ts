import {
  useListTablePoliciesQuery,
  useListTableTriggersQuery,
} from "@/hooks/api/table/behavior";
import {
  useGetTablePartitionMetadataQuery,
  useListTableColumnsQuery,
  useListTableConstraintsQuery,
  useListTableIndexesQuery,
} from "@/hooks/api/table/structure";
import { QUERY_STALE_TIME } from "@/lib/query/defaults";

const TABLE_METADATA_QUERY_OPTIONS = {
  staleTime: QUERY_STALE_TIME.static,
} as const;

export const useTableMetadata = (tableResourceName: string) => {
  const tableResourceInput = { parent: tableResourceName };

  const columnsQuery = useListTableColumnsQuery(
    tableResourceInput,
    TABLE_METADATA_QUERY_OPTIONS
  );

  const constraintsQuery = useListTableConstraintsQuery(
    tableResourceInput,
    TABLE_METADATA_QUERY_OPTIONS
  );

  const indexesQuery = useListTableIndexesQuery(
    tableResourceInput,
    TABLE_METADATA_QUERY_OPTIONS
  );

  const policiesQuery = useListTablePoliciesQuery(
    tableResourceInput,
    TABLE_METADATA_QUERY_OPTIONS
  );

  const triggersQuery = useListTableTriggersQuery(
    tableResourceInput,
    TABLE_METADATA_QUERY_OPTIONS
  );

  const partitionMetadataQuery = useGetTablePartitionMetadataQuery(
    tableResourceName,
    TABLE_METADATA_QUERY_OPTIONS
  );

  const keys = { constraintsQuery, indexesQuery };
  const columns = { columnsQuery, ...keys };

  return {
    columns,
    constraints: { query: constraintsQuery },
    definition: {
      ...columns,
      partitionMetadataQuery,
      policiesQuery,
      triggersQuery,
    },
    indexes: { query: indexesQuery },
    keys,
    partitions: { query: partitionMetadataQuery },
    policies: { query: policiesQuery },
    triggers: { query: triggersQuery },
  };
};
