import type { TableIndex } from "@/protogen/querylane/console/v1alpha1/table_pb";

const SIMPLE_SQL_IDENTIFIER_PATTERN = /^[a-z_][a-z0-9_]*$/u;

const formatIndexSqlIdentifier = (identifier: string) => {
  if (SIMPLE_SQL_IDENTIFIER_PATTERN.test(identifier)) {
    return identifier;
  }

  return `"${identifier.replaceAll('"', '""')}"`;
};

const formatIndexQualifiedTableName = (schemaName: string, tableName: string) =>
  `${formatIndexSqlIdentifier(schemaName)}.${formatIndexSqlIdentifier(tableName)}`;

const formatIndexSqlColumns = (index: TableIndex) => {
  const keyParts = getIndexKeyParts(index);

  if (keyParts.length === 0) {
    return "/* expression */";
  }

  return keyParts.map((value) => formatIndexKeyPartForSql(value)).join(", ");
};

const createIndexSql = ({
  index,
  schemaName,
  tableName,
}: {
  index: TableIndex;
  schemaName: string;
  tableName: string;
}) => {
  if (index.definition) {
    return index.definition;
  }

  const unique = index.isUnique ? "UNIQUE " : "";

  const indexName = formatIndexSqlIdentifier(
    index.indexName || "unnamed_index"
  );

  const method = index.method || "btree";
  const columns = formatIndexSqlColumns(index);

  const included =
    index.includedColumns.length > 0
      ? ` INCLUDE (${index.includedColumns.map(formatIndexSqlIdentifier).join(", ")})`
      : "";

  const predicate = index.predicate ? ` WHERE ${index.predicate}` : "";

  return `CREATE ${unique}INDEX ${indexName} ON ${formatIndexQualifiedTableName(
    schemaName,
    tableName
  )} USING ${method} (${columns})${included}${predicate}`;
};

const formatIndexKeyPartForSql = (keyPart: string) => {
  if (SIMPLE_SQL_IDENTIFIER_PATTERN.test(keyPart)) {
    return keyPart;
  }

  if (
    keyPart.startsWith('"') ||
    keyPart.includes("(") ||
    keyPart.includes(" ")
  ) {
    return keyPart;
  }

  return formatIndexSqlIdentifier(keyPart);
};

const getIndexKeyParts = (index: TableIndex) => {
  if (index.keyParts.length > 0) {
    return index.keyParts;
  }

  return index.keyColumns;
};

export { createIndexSql, getIndexKeyParts };
