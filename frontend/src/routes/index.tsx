import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { en } from "zod/locales";
import { z } from "zod/mini";
import { AccessDenied } from "@/components/access/permission-gate";
import { ConfigManagedEmptyState } from "@/components/instance-connection/config-managed/empty-state";
import { BrandedLoadingState } from "@/components/section-feedback/branded-loading-state";
import { AppErrorView } from "@/components/shell/errors/error-view";
import { InternalStorageRecoveryAction } from "@/components/shell/errors/internal-storage-recovery";
import { AppShellFrame } from "@/components/shell/frame";
import { useConsoleConfigStatus, usePermissions } from "@/hooks/api/console";
import { useDb } from "@/lib/database/context-state";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { isNonEmptyString } from "@/lib/value-guards";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { useSetupStore } from "@/stores/setup/store";

z.config(en());

const homeSearchSchema = z.object({
  instanceId: z.optional(z.string().check(z.minLength(1))),
});

const resolveHomeInstanceId = ({
  instances,
  requestedInstanceId,
}: {
  instances: ReturnType<typeof useDb>["instances"];
  requestedInstanceId?: string | undefined;
}) => {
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
};

const useRegistrationAccess = (
  noInstances: boolean,
  managed: boolean,
  ready: boolean
) => {
  const { can, isLoaded } = usePermissions();
  const canCreate = can(Permission.INSTANCES_CREATE);
  const canRegister = noInstances && ready && !managed;

  return {
    redirect: canRegister && canCreate,
    denied: canRegister && isLoaded && !canCreate,
  };
};

const HomeRedirectPage = () => {
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const { instances, queryStates, retryInstanceCatalog } = useDb();
  const instancesState = queryStates.instances;
  const hasInstanceError = Boolean(instancesState.error);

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
    instancesState.status === "success" && instances.length === 0;

  const { redirect: shouldRedirectToNewInstance, denied } =
    useRegistrationAccess(noInstances, isConfigManaged, isModeLoaded);

  useEffect(() => {
    if (!isNonEmptyString(targetInstanceId)) {
      if (!shouldRedirectToNewInstance) {
        return;
      }

      handleNavigationResult(
        navigate({
          replace: true,
          to: "/new-instance",
        }),
        { area: "home.new-instance-redirect" }
      );

      return;
    }

    const destination =
      targetInstance?.credentialsUnreadable === true
        ? "/instances/$instanceId/configuration"
        : "/instances/$instanceId";

    handleNavigationResult(
      navigate({
        params: { instanceId: targetInstanceId },
        replace: true,
        to: destination,
      }),
      { area: "home.instance-redirect" }
    );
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

  if (instancesState.isSuppressed) {
    return (
      <AccessDenied
        feature="Viewing instances"
        permission={Permission.INSTANCES_READ}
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

  if (hasInstanceError) {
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
};

const Route = createFileRoute("/")({
  component: HomeRedirectPage,
  validateSearch: homeSearchSchema,
});

export { Route, resolveHomeInstanceId };
