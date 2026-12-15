const encodeResourceSegment = (segment: string) =>
  segment.replaceAll("%", "%25").replaceAll("/", "%2F");

export const buildInstanceName = (instanceId: string) =>
  `instances/${encodeResourceSegment(instanceId)}`;

export const buildDatabaseName = (instanceId: string, databaseId: string) =>
  `${buildInstanceName(instanceId)}/databases/${encodeResourceSegment(databaseId)}`;

export const buildRoleName = (instanceId: string, roleId: string) =>
  `${buildInstanceName(instanceId)}/roles/${roleId}`;

export const buildSchemaName = (
  instanceId: string,
  databaseId: string,
  schemaId: string
) =>
  `${buildDatabaseName(instanceId, databaseId)}/schemas/${encodeResourceSegment(schemaId)}`;

export const buildTableName = ({
  instanceId,
  databaseId,
  schemaId,
  tableId,
}: {
  instanceId: string;
  databaseId: string;
  schemaId: string;
  tableId: string;
}) =>
  `${buildSchemaName(instanceId, databaseId, schemaId)}/tables/${encodeResourceSegment(tableId)}`;

export const buildViewName = ({
  instanceId,
  databaseId,
  schemaId,
  viewId,
}: {
  instanceId: string;
  databaseId: string;
  schemaId: string;
  viewId: string;
}) =>
  `${buildSchemaName(instanceId, databaseId, schemaId)}/views/${encodeResourceSegment(viewId)}`;
