import { parseTableQualifiedName } from "@/lib/resources/parse";
import type { TablePartition } from "@/protogen/querylane/console/v1alpha1/table_pb";

const formatPartitionResourceLabel = (resourceName: string) => {
  if (!resourceName) {
    return "—";
  }

  try {
    const { schema, table } = parseTableQualifiedName(resourceName);

    return `${schema}.${table}`;
  } catch {
    return resourceName;
  }
};

const partitionSchemaName = (partition: TablePartition) => {
  if (!partition.table) {
    return "—";
  }

  try {
    return parseTableQualifiedName(partition.table).schema;
  } catch {
    return "—";
  }
};

export { formatPartitionResourceLabel, partitionSchemaName };
