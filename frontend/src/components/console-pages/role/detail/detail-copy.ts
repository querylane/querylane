"use client";

function connLimitDescription(connLimit: number) {
  if (connLimit < 0) {
    return "No limit on concurrent connections.";
  }

  if (connLimit === 0) {
    return "No connections allowed.";
  }

  return `Up to ${connLimit} concurrent connections.`;
}

function connLimitDisplay(connLimit: number) {
  if (connLimit < 0) {
    return "Unlimited";
  }

  if (connLimit === 0) {
    return "No connections";
  }

  return `Limit ${connLimit}`;
}

function directGrantsSubText({
  deferred,
  effectiveDbId,
  error,
  grantSchemaCount,
  grantsReady,
}: {
  deferred?: boolean | undefined;
  effectiveDbId: string | null;
  error: unknown;
  grantSchemaCount: number;
  grantsReady: boolean;
}) {
  if (effectiveDbId === null) {
    return "No databases";
  }

  if (Boolean(error)) {
    return "Unavailable";
  }

  if (deferred === true) {
    return "Open Grants to load direct grants";
  }

  return grantsReady
    ? `objects across ${grantSchemaCount} schema${grantSchemaCount === 1 ? "" : "s"}`
    : undefined;
}

function ownedSubText({
  databaseName,
  deferred,
  effectiveDbId,
  error,
  ownedCount,
  ownedReady,
}: {
  databaseName: string | undefined;
  deferred?: boolean | undefined;
  effectiveDbId: string | null;
  error: unknown;
  ownedCount: number;
  ownedReady: boolean;
}) {
  if (effectiveDbId === null) {
    return "No databases";
  }

  if (Boolean(error)) {
    return "Unavailable";
  }

  if (deferred === true) {
    return "Open Grants to load ownership";
  }

  const ownedSummary =
    ownedCount > 0
      ? `object${ownedCount === 1 ? "" : "s"} in ${databaseName ?? "db"}`
      : "no owned objects";

  return ownedReady ? ownedSummary : undefined;
}

function rlsNoteText({
  bypassesRls,
  isSuperuser,
  tableAccessActive,
}: {
  bypassesRls: boolean;
  isSuperuser: boolean;
  tableAccessActive: boolean;
}) {
  if (isSuperuser || bypassesRls) {
    return "Row-level security is bypassed entirely by this role.";
  }

  if (tableAccessActive) {
    return "Row-level security may still restrict which rows are visible — table access alone doesn't override RLS policies.";
  }

  return null;
}

export {
  connLimitDescription,
  connLimitDisplay,
  directGrantsSubText,
  ownedSubText,
  rlsNoteText,
};
