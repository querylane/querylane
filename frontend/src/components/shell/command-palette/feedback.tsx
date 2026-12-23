"use client";

import { CommandEmpty } from "@/components/ui/querylane/overlays/command/results";

const PaletteQueryStatus = ({
  error,
  errorMessage,
  isPending,
  loadingMessage,
}: {
  error: unknown;
  errorMessage: string;
  isPending: boolean;
  loadingMessage: string;
}) => {
  if (isPending) {
    return (
      <output className="block px-4 py-3 text-xs text-muted-foreground">
        {loadingMessage}
      </output>
    );
  }

  const hasError = Boolean(error);

  if (hasError) {
    return <p className="px-4 py-3 text-xs text-destructive">{errorMessage}</p>;
  }

  return null;
};

const PaletteSearchFeedback = ({
  catalogError,
  catalogIsPending,
  hasDatabaseScope,
  hasRoleSearch,
  rolesError,
  rolesIsPending,
}: {
  catalogError: unknown;
  catalogIsPending: boolean;
  hasDatabaseScope: boolean;
  hasRoleSearch: boolean;
  rolesError: unknown;
  rolesIsPending: boolean;
}) => {
  const catalogPending = hasDatabaseScope && catalogIsPending;
  const rolesPending = hasRoleSearch && rolesIsPending;
  const catalogFailed = hasDatabaseScope && Boolean(catalogError);
  const rolesFailed = hasRoleSearch && Boolean(rolesError);

  const searchIncomplete =
    catalogPending || rolesPending || catalogFailed || rolesFailed;

  return (
    <>
      {searchIncomplete ? null : (
        <CommandEmpty>No matches: try a table or role name</CommandEmpty>
      )}
      <PaletteQueryStatus
        error={hasDatabaseScope ? catalogError : null}
        errorMessage="Could not load database objects"
        isPending={catalogPending}
        loadingMessage="Loading database objects…"
      />
      {hasRoleSearch ? (
        <PaletteQueryStatus
          error={rolesError}
          errorMessage="Could not load roles"
          isPending={rolesPending}
          loadingMessage="Loading roles…"
        />
      ) : null}
    </>
  );
};

export { PaletteSearchFeedback };
