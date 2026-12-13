function tableNodeId(schemaName: string, tableName: string) {
  return `table:${schemaName}.${tableName}`;
}

function viewNodeId(schemaName: string, viewName: string) {
  return `view:${schemaName}.${viewName}`;
}

function schemaNodeId(schemaName: string) {
  return `schema:${schemaName}`;
}

export { schemaNodeId, tableNodeId, viewNodeId };
