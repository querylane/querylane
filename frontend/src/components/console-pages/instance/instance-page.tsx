import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AccessDenied, Can } from "@/components/access/permission-gate";
import {
  deleteInstanceFromPage,
  getInstanceDeleteDestination,
  getInstanceDeleteDisabledReason,
} from "@/components/console-pages/instance/delete-instance";
import { renderLoadedInstancePageContent } from "@/components/console-pages/instance/loaded-content";
import { useInstanceAccess } from "@/components/console-pages/instance/page-access";
import type { InstanceSection } from "@/components/console-pages/instance/page-types";
import { saveInstanceConfiguration } from "@/components/console-pages/instance/save-configuration";
import {
  InstanceNotFoundState,
  ResourcePageState,
} from "@/components/console-pages/layout/console-layout";
import { useGetInstanceQuery } from "@/hooks/api/instance/detail";
import {
  useDeleteInstanceMutation,
  useUpdateInstanceMutation,
} from "@/hooks/api/instance/mutations";
import { useDb } from "@/lib/database/context-state";
import { createResourceLoader } from "@/lib/resources/loader";
import { buildInstanceName } from "@/lib/resources/names";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import { handleAsyncAction } from "@/lib/ui-action";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import type { Instance } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { Instance_CredentialState } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { useInstanceLiveData } from "./live-data";

interface InstancePageProps {
  instanceId: string;
  searchRoute: UrlTableSearchRoute;
  section: InstanceSection;
}

const BackendInstancePage = (props: InstancePageProps) => (
  <Can
    fallback={
      <AccessDenied
        feature="Viewing instance details"
        permission={Permission.INSTANCES_READ}
      />
    }
    permission={Permission.INSTANCES_READ}
  >
    <InstancePage {...props} />
  </Can>
);

const InstancePage = ({
  instanceId,
  searchRoute,
  section,
}: InstancePageProps) => {
  const navigate = useNavigate({ from: searchRoute });

  const {
    databases,
    instances,
    navigateToDatabase,
    queryStates,
    retryInstanceCatalog,
    selectedInstance,
  } = useDb();

  const instanceQuery = useGetInstanceQuery(
    {
      name: buildInstanceName(instanceId),
    },
    {
      enabled: Boolean(instanceId),
      refetchOnWindowFocus: false,
    }
  );

  const { instance, serverInfo } = instanceQuery.data ?? {};

  const credentialsUnreadable =
    instance !== undefined &&
    instance.credentialState !== Instance_CredentialState.UNSPECIFIED;

  const redirectUnreadableCredentialsToConfiguration =
    function redirectUnreadableCredentialsToConfiguration() {
      if (!(credentialsUnreadable && section === "overview")) {
        return;
      }

      handleNavigationResult(
        navigate({
          params: { instanceId },
          replace: true,
          to: "/instances/$instanceId/configuration",
        }),
        {
          area: "console.instance.credentials-recovery",
        }
      );
    };

  useEffect(redirectUnreadableCredentialsToConfiguration, [
    credentialsUnreadable,
    instanceId,
    navigate,
    section,
  ]);

  const access = useInstanceAccess();

  const {
    extensionsInstalledCount,
    handleRefresh,
    liveData,
    overview,
    overviewQuery,
    partialErrors,
  } = useInstanceLiveData({
    access,
    instanceId,
    instanceQuery,
    isConnected: selectedInstance?.status === "connected",
    retryInstanceCatalog,
    section,
  });

  const isConfigManaged = access.managed;
  const updateInstanceMutation = useUpdateInstanceMutation();
  const deleteInstanceMutation = useDeleteInstanceMutation();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [configFormResetKey, setConfigFormResetKey] = useState(0);

  const [formNotice, setFormNotice] = useState<{
    message: string;
    variant: "error" | "success";
  } | null>(null);

  const isInstanceMutationPending =
    updateInstanceMutation.isPending || deleteInstanceMutation.isPending;

  const loader = createResourceLoader(instanceQuery, "console.instance");

  const dependencyError = [
    instanceQuery.error,
    queryStates.instances.error,
    queryStates.databases.error,
  ].find((error) => error !== null && error !== undefined);

  const isRefreshing = instanceQuery.isFetching;

  const deleteDisabledReason = getInstanceDeleteDisabledReason({
    credentialsUnreadable,
    instanceCatalogHasData: queryStates.instances.hasData,
    instanceCatalogHasError: Boolean(queryStates.instances.error),
    instanceCatalogHasResolved: queryStates.instances.hasResolved,
    instanceCount: instances.length,
  });

  const deleteDestination = getInstanceDeleteDestination({
    credentialsUnreadable,
    deleteDisabledReason,
    instanceCount: instances.length,
  });

  const handleInvalidSave = (
    message = "Fix the highlighted fields, then save again."
  ) => {
    setFormNotice({
      message,
      variant: "error",
    });
  };

  const handleSave = async (editedInstance: Instance, updatePaths: string[]) =>
    await saveInstanceConfiguration(editedInstance, updatePaths, {
      instance,
      instanceQuery,
      isConfigManaged: !access.edit,
      overviewQuery,
      setConfigFormResetKey,
      setFormNotice,
      updateInstanceMutation,
    });

  const handleDelete = async () => {
    await deleteInstanceFromPage({
      deleteDestination,
      deleteDisabledReason,
      deleteInstanceMutation,
      instance,
      isConfigManaged: !access.remove,
      navigate,
      setFormNotice,
      setIsDeleteDialogOpen,
    });
  };

  const databasesUnavailable =
    queryStates.databases.isSuppressed && !queryStates.databases.hasData;

  return (
    <ResourcePageState
      {...loader.pageStateProps}
      notFoundState={<InstanceNotFoundState />}
      title="Loading instance"
    >
      {instance
        ? renderLoadedInstancePageContent({
            access,
            configFormResetKey,
            connectionStatus: selectedInstance?.status ?? "disconnected",
            databases,
            databasesUnavailable,
            dependencyError,
            deleteDisabledReason,
            deletePending: deleteInstanceMutation.isPending,
            extensionsInstalledCount,
            formNotice,
            instance,
            instanceId,
            isConfigManaged,
            isDeleteDialogOpen,
            isInstanceMutationPending,
            isRefreshing,
            lastRefreshedAt: instanceQuery.dataUpdatedAt,
            liveData,
            navigateToDatabase,
            onDelete: handleAsyncAction(handleDelete),
            onInvalidSave: handleInvalidSave,
            onOpenDeleteDialogChange: setIsDeleteDialogOpen,
            onRefresh: handleRefresh,
            onSave: handleSave,
            overview,
            partialErrors,
            queryState: queryStates.databases,
            searchRoute,
            section,
            serverInfo,
          })
        : null}
    </ResourcePageState>
  );
};

export { BackendInstancePage };
