import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { en } from "zod/locales";
import { z } from "zod/mini";
import { AppErrorView } from "@/components/app-error-view";
import { AppShellFrame } from "@/components/app-shell-frame";
import { BrandedLoadingState } from "@/components/branded-loading-state";
import { ConfigManagedEmptyState } from "@/components/config-managed-empty-state";
import { InternalStorageRecoveryAction } from "@/components/internal-storage-recovery";
import { AccessDenied } from "@/components/permission-gate";
import { useConsoleConfigStatus, usePermissions } from "@/hooks/api/console";
import { useDb } from "@/lib/db-context-state";
import { handleNavigationError } from "@/lib/navigation-errors";
import { normalizeAppUiError } from "@/lib/ui-error";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { useSetupStore } from "@/stores/setup-store";

z.config(en());

const homeSearchSchema = z.object({
  instanceId: z.optional(z.string().check(z.minLength(1))),
});

function resolveHomeInstanceId({
  instances,
  requestedInstanceId,
}: {
  instances: ReturnType<typeof useDb>["instances"];
  requestedInstanceId?: string | undefined;
}): string | null {
  if (instances.length === 0) {
    return null;
  }

  if (isNonEmptyString(requestedInstanceId)) {
    const requestedInstance = instances.find(
      (instance) => instance.id === requestedInstanceId
    );
    if (requestedInstance) {
      return requestedInstance.id;
    }
  }

  return (
    instances.find((instance) => !instance.credentialsUnreadable)?.id ??
    instances[0]?.id ??
    null
  );
}

function useRegistrationAccess(
  noInstances: boolean,
  managed: boolean,
  ready: boolean
) {
  const { can, isLoaded } = usePermissions();
  const canCreate = can(Permission.INSTANCES_CREATE);
  const canRegister = noInstances && ready && !managed;
  return {
    redirect: canRegister && canCreate,
    denied: canRegister && isLoaded && !canCreate,
  };
}

function HomeRedirectPage() {
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const { instances, queryStates, retryInstanceCatalog } = useDb();
  const instancesState = queryStates.instances;
  const showDegradedRecovery = useSetupStore(
    (state) => state.showDegradedBanner
  );
  const {
    configFilePath,
    isConfigManaged,
    isLoaded: isModeLoaded,
  } = useConsoleConfigStatus();
  const targetInstanceId = resolveHomeInstanceId({
    instances,
    requestedInstanceId: search.instanceId,
  });
  const targetInstance = instances.find(
    (instance) => instance.id === targetInstanceId
  );
  const noInstances =
    instancesState.hasResolved &&
    !Boolean(instancesState.error) &&
    instances.length === 0;
  // Only redirect to /new-instance once we know the management mode.
  // Without this gate, a config-managed empty deployment would redirect
  // before GetConsoleConfig resolves.
  const { redirect: shouldRedirectToNewInstance, denied } =
    useRegistrationAccess(noInstances, isConfigManaged, isModeLoaded);

  // redirect to default instance
  useEffect(() => {
    if (!isNonEmptyString(targetInstanceId)) {
      if (!shouldRedirectToNewInstance) {
        return;
      }

      navigate({
        replace: true,
        to: "/new-instance",
      }).catch((error: unknown) => {
        handleNavigationError(error, { area: "home.new-instance-redirect" });
      });

      return;
    }

    const destination =
      targetInstance?.credentialsUnreadable === true
        ? "/instances/$instanceId/configuration"
        : "/instances/$instanceId";
    navigate({
      params: { instanceId: targetInstanceId },
      replace: true,
      to: destination,
    }).catch((error: unknown) => {
      handleNavigationError(error, { area: "home.instance-redirect" });
    });
  }, [
    navigate,
    shouldRedirectToNewInstance,
    targetInstance?.credentialsUnreadable,
    targetInstanceId,
  ]);

  if (isNonEmptyString(targetInstanceId)) {
    return (
      <BrandedLoadingState
        description="Opening the first available instance."
        title="Loading Querylane"
        variant="fullscreen"
      />
    );
  }

  if (noInstances && isConfigManaged) {
    return (
      <ConfigManagedEmptyState
        configFilePath={configFilePath || undefined}
        variant="fullscreen"
      />
    );
  }

  if (denied) {
    return (
      <AccessDenied
        feature="Adding instances"
        permission={Permission.INSTANCES_CREATE}
      />
    );
  }
  if (shouldRedirectToNewInstance) {
    return (
      <BrandedLoadingState
        description="Opening instance registration."
        title="Loading Querylane"
        variant="fullscreen"
      />
    );
  }

  if (Boolean(instancesState.error)) {
    return (
      <AppShellFrame>
        <AppErrorView
          actions={
            <InternalStorageRecoveryAction
              configFilePath={configFilePath || undefined}
              show={showDegradedRecovery}
            />
          }
          error={normalizeAppUiError(instancesState.error, {
            area: "home-route",
            source: "query",
            surface: "route",
          })}
          onRetry={retryInstanceCatalog}
          variant="page"
        />
      </AppShellFrame>
    );
  }

  return (
    <BrandedLoadingState
      description="Looking up available instances."
      title="Loading Querylane"
      variant="fullscreen"
    />
  );
}

const Route = createFileRoute("/")({
  component: HomeRedirectPage,
  validateSearch: homeSearchSchema,
});

export { Route, resolveHomeInstanceId };
