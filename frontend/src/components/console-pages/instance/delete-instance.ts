import type { useNavigate } from "@tanstack/react-router";
import type { Dispatch, SetStateAction } from "react";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import type { FormNotice } from "@/components/console-pages/instance/page-types";
import type { useDeleteInstanceMutation } from "@/hooks/api/instance/mutations";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { handleNavigationError } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";

const LAST_INSTANCE_DELETE_DISABLED_REASON =
  "Querylane needs at least one registered instance. Add another instance before deleting this one.";

const EMPTY_INSTANCE_CATALOG_DELETE_DISABLED_REASON =
  "No registered instances were found. Refresh the instance list before deleting.";

function getInstanceDeleteDisabledReason({
  credentialsUnreadable,
  instanceCatalogHasError,
  instanceCatalogHasData,
  instanceCatalogHasResolved,
  instanceCount,
}: {
  credentialsUnreadable: boolean;
  instanceCatalogHasError: boolean;
  instanceCatalogHasData: boolean;
  instanceCatalogHasResolved: boolean;
  instanceCount: number;
}) {
  if (instanceCatalogHasError) {
    return "Could not verify registered instances. Refresh data before deleting.";
  }

  if (!(instanceCatalogHasData || instanceCatalogHasResolved)) {
    return "Checking registered instances before delete.";
  }

  if (credentialsUnreadable) {
    return null;
  }

  if (instanceCount === 0) {
    return EMPTY_INSTANCE_CATALOG_DELETE_DISABLED_REASON;
  }

  if (instanceCount <= 1) {
    return LAST_INSTANCE_DELETE_DISABLED_REASON;
  }

  return null;
}

function getInstanceDeleteDestination({
  credentialsUnreadable,
  deleteDisabledReason,
  instanceCount,
}: {
  credentialsUnreadable: boolean;
  deleteDisabledReason: string | null;
  instanceCount: number;
}) {
  if (
    !credentialsUnreadable ||
    isNonEmptyString(deleteDisabledReason) ||
    instanceCount > 1
  ) {
    return "/";
  }

  return "/new-instance";
}

function runDeleteNavigationFollowUp(promise: Promise<unknown>) {
  promise.catch((error: unknown) => {
    handleNavigationError(error, {
      area: "console.instance.delete.navigate-home",
    });
  });
}

async function deleteInstanceFromPage({
  deleteDestination,
  deleteDisabledReason,
  deleteInstanceMutation,
  instance,
  isConfigManaged,
  navigate,
  setFormNotice,
  setIsDeleteDialogOpen,
}: {
  deleteDestination: "/" | "/new-instance";
  deleteDisabledReason: string | null;
  deleteInstanceMutation: ReturnType<typeof useDeleteInstanceMutation>;
  instance: InstanceRecord | undefined;
  isConfigManaged: boolean;
  navigate: ReturnType<typeof useNavigate>;
  setFormNotice: Dispatch<SetStateAction<FormNotice>>;
  setIsDeleteDialogOpen: Dispatch<SetStateAction<boolean>>;
}) {
  if (!instance || isConfigManaged) {
    return;
  }

  if (isNonEmptyString(deleteDisabledReason)) {
    setIsDeleteDialogOpen(false);

    setFormNotice({
      message: deleteDisabledReason,
      variant: "error",
    });

    return;
  }

  setIsDeleteDialogOpen(false);

  try {
    await deleteInstanceMutation.mutateAsync({
      name: instance.name,
    });

    runDeleteNavigationFollowUp(
      navigate({
        replace: true,
        to: deleteDestination,
      })
    );
  } catch (error) {
    const uiError = normalizeAppUiError(error, {
      action: "delete instance",
      area: "console.instance.configuration",
      source: "mutation",
      surface: "inline",
    });

    setFormNotice({ message: uiError.message, variant: "error" });
  }
}

export {
  deleteInstanceFromPage,
  getInstanceDeleteDestination,
  getInstanceDeleteDisabledReason,
};
