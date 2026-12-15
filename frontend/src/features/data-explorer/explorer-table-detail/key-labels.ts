import { parseTableQualifiedName } from "@/lib/resources/parse";

const formatColumnList = (columnNames: string[]) =>
  columnNames.length > 0 ? columnNames.join(", ") : "—";

const formatReferencedTable = (referencedTable: string) => {
  if (!referencedTable) {
    return "";
  }

  try {
    const { schema, table } = parseTableQualifiedName(referencedTable);

    return `${schema}.${table}`;
  } catch {
    return referencedTable;
  }
};

export { formatColumnList, formatReferencedTable };
