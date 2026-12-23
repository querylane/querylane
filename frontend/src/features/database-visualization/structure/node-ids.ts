const tableNodeId = (schemaName: string, tableName: string) =>
  `table:${schemaName}.${tableName}`;

const viewNodeId = (schemaName: string, viewName: string) =>
  `view:${schemaName}.${viewName}`;

const schemaNodeId = (schemaName: string) => `schema:${schemaName}`;

export { schemaNodeId, tableNodeId, viewNodeId };
