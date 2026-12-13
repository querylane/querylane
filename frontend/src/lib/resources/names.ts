function encodeResourceSegment(segment: string) {
  return segment.replaceAll("%", "%25").replaceAll("/", "%2F");
}

export function buildInstanceName(instanceId: string) {
  return `instances/${encodeResourceSegment(instanceId)}`;
}

export function buildDatabaseName(instanceId: string, databaseId: string) {
  return `${buildInstanceName(instanceId)}/databases/${encodeResourceSegment(databaseId)}`;
}

export function buildRoleName(instanceId: string, roleId: string) {
  return `${buildInstanceName(instanceId)}/roles/${roleId}`;
}

export function buildSchemaName(
  instanceId: string,
  databaseId: string,
  schemaId: string
) {
  return `${buildDatabaseName(instanceId, databaseId)}/schemas/${encodeResourceSegment(schemaId)}`;
}

export function buildTableName({
  instanceId,
  databaseId,
  schemaId,
  tableId,
}: {
  instanceId: string;
  databaseId: string;
  schemaId: string;
  tableId: string;
}) {
  return `${buildSchemaName(instanceId, databaseId, schemaId)}/tables/${encodeResourceSegment(tableId)}`;
}

export function buildViewName({
  instanceId,
  databaseId,
  schemaId,
  viewId,
}: {
  instanceId: string;
  databaseId: string;
  schemaId: string;
  viewId: string;
}) {
  return `${buildSchemaName(instanceId, databaseId, schemaId)}/views/${encodeResourceSegment(viewId)}`;
}
