import { parseTableQualifiedName } from "@/lib/resources/parse";

function formatColumnList(columnNames: string[]) {
  return columnNames.length > 0 ? columnNames.join(", ") : "—";
}

function formatReferencedTable(referencedTable: string) {
  if (!referencedTable) {
    return "";
  }

  try {
    const { schema, table } = parseTableQualifiedName(referencedTable);

    return `${schema}.${table}`;
  } catch {
    return referencedTable;
  }
}

export { formatColumnList, formatReferencedTable };
