import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  deleteInstanceFromPage,
  getInstanceDeleteDestination,
  getInstanceDeleteDisabledReason,
} from "@/components/console-pages/instance/delete-instance";
import {
  buildInstanceLiveData,
  getConnectedOverview,
  getInstalledExtensionCount,
  getInstanceLiveDataVisibility,
  getVisiblePartialErrors,
} from "@/components/console-pages/instance/live-data";
import { renderLoadedInstancePageContent } from "@/components/console-pages/instance/loaded-content";
import { useInstanceAccess } from "@/components/console-pages/instance/page-access";
import type { InstanceSection } from "@/components/console-pages/instance/page-types";
import { refreshInstancePageData } from "@/components/console-pages/instance/refresh-data";
import { saveInstanceConfiguration } from "@/components/console-pages/instance/save-configuration";
import {
  InstanceNotFoundState,
  ResourcePageState,
} from "@/components/console-pages/layout/console-layout";
import {
  extensionsForDatabaseQueryInput,
  useListAllExtensionsQuery,
} from "@/hooks/api/extension";
import { useGetInstanceQuery } from "@/hooks/api/instance/detail";
import {
  useDeleteInstanceMutation,
  useUpdateInstanceMutation,
} from "@/hooks/api/instance/mutations";
import {
  useCheckInstanceActivityQuery,
  useCheckInstanceHealthQuery,
  useGetInstanceOverviewQuery,
} from "@/hooks/api/instance/observability";
import {
  quantizedMetricsAnchor,
  useInstanceMetricsQuery,
  useInstancePreviousMetricsQuery,
} from "@/hooks/api/metrics";
import { useDb } from "@/lib/database/context-state";
import { DEFAULT_METRIC_RANGE } from "@/lib/metrics/ranges";
import { createResourceLoader } from "@/lib/resources/loader";
import { buildInstanceName } from "@/lib/resources/names";
import { handleNavigationError } from "@/lib/routes/navigation-errors";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import { handleAsyncAction } from "@/lib/ui-action";
import type { Instance } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { Instance_CredentialState } from "@/protogen/querylane/console/v1alpha1/instance_pb";

function BackendInstancePage({
  instanceId,
  searchRoute,
  section,
}: {
  instanceId: string;
  searchRoute: UrlTableSearchRoute;
  section: InstanceSection;
}) {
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

  const instanceData = instanceQuery.data ?? {
    instance: undefined,
    serverInfo: undefined,
    partialErrors: undefined,
  };

  const { instance, serverInfo } = instanceData;
  const instanceName = buildInstanceName(instanceId);

  const credentialsUnreadable =
    instance !== undefined &&
    instance.credentialState !== Instance_CredentialState.UNSPECIFIED;

  useEffect(
    function redirectUnreadableCredentialsToConfiguration() {
      if (!(credentialsUnreadable && section === "overview")) {
        return;
      }

      navigate({
        params: { instanceId },
        replace: true,
        to: "/instances/$instanceId/configuration",
      }).catch((error: unknown) => {
        handleNavigationError(error, {
          area: "console.instance.credentials-recovery",
        });
      });
    },
    [credentialsUnreadable, instanceId, navigate, section]
  );

  const isConnected = selectedInstance?.status === "connected";

  const access = useInstanceAccess();

  const overviewQuery = useGetInstanceOverviewQuery(
    {
      name: instanceName,
    },
    {
      enabled: access.activity(isConnected),
      refetchOnWindowFocus: false,
    }
  );

  const overview = getConnectedOverview({
    isConnected,
    overview: overviewQuery.data?.instanceOverview,
  });

  const liveDataVisibility = getInstanceLiveDataVisibility({
    isConnected,
    section,
  });

  const [metricsRangeHours, setMetricsRangeHours] = useState(
    DEFAULT_METRIC_RANGE.hours
  );

  const [metricsAnchorMs, setMetricsAnchorMs] = useState(
    quantizedMetricsAnchor
  );

  const metricsQuery = useInstanceMetricsQuery({
    instanceId,
    anchorMs: metricsAnchorMs,
    rangeHours: metricsRangeHours,
    options: {
      enabled: access.metrics(liveDataVisibility.overview),
      placeholderData: (previous) => previous,
      refetchOnWindowFocus: false,
    },
  });

  const previousMetricsQuery = useInstancePreviousMetricsQuery({
    instanceId,
    anchorMs: metricsAnchorMs,
    rangeHours: metricsRangeHours,
    options: {
      enabled: access.metrics(liveDataVisibility.overview),
      placeholderData: (previous) => previous,
      refetchOnWindowFocus: false,
    },
  });

  const healthQuery = useCheckInstanceHealthQuery(
    {
      name: instanceName,
    },
    {
      enabled: access.activity(liveDataVisibility.overview),
      refetchOnWindowFocus: false,
    }
  );

  const activityQuery = useCheckInstanceActivityQuery(
    {
      name: instanceName,
    },
    {
      enabled: access.activity(liveDataVisibility.activity),
      refetchOnWindowFocus: false,
    }
  );

  const configuredDatabase = instance?.config?.database ?? "";

  const extensionsQuery = useListAllExtensionsQuery(
    extensionsForDatabaseQueryInput({
      databaseId: configuredDatabase,
      instanceId,
    }),
    {
      enabled: access.extensions(section, isConnected, configuredDatabase),
      refetchOnWindowFocus: false,
    }
  );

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

  const handleRefresh = () => {
    refreshInstancePageData({
      activityQuery,
      configuredDatabase,
      extensionsQuery,
      healthQuery,
      instanceQuery,
      isConnected,
      metricsQuery,
      overviewQuery,
      previousMetricsQuery,
      retryInstanceCatalog,
      section,
      setMetricsAnchorMs,
      showActivityLiveData: liveDataVisibility.activity,
      showOverviewLiveData: liveDataVisibility.overview,
    });
  };

  const handleInvalidSave = (
    message = "Fix the highlighted fields, then save again."
  ) => {
    setFormNotice({
      message,
      variant: "error",
    });
  };

  const handleSave = (editedInstance: Instance, updatePaths: string[]) =>
    saveInstanceConfiguration(editedInstance, updatePaths, {
      instance,
      instanceQuery,
      isConfigManaged: !access.edit,
      isConnected,
      overviewQuery,
      setConfigFormResetKey,
      setFormNotice,
      updateInstanceMutation,
    });

  const handleDelete = () =>
    deleteInstanceFromPage({
      deleteDestination,
      deleteDisabledReason,
      deleteInstanceMutation,
      instance,
      isConfigManaged: !access.remove,
      navigate,
      setFormNotice,
      setIsDeleteDialogOpen,
    });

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
            extensionsInstalledCount: getInstalledExtensionCount(
              extensionsQuery.data?.extensions
            ),
            formNotice,
            instance,
            instanceId,
            isConfigManaged,
            isDeleteDialogOpen,
            isInstanceMutationPending,
            isRefreshing,
            lastRefreshedAt: instanceQuery.dataUpdatedAt,
            liveData: buildInstanceLiveData({
              activityQuery,
              healthQuery,
              metricsQuery,
              previousMetricsQuery,
              overview,
              metricsRangeHours,
              setMetricsRangeHours,
            }),
            navigateToDatabase,
            onDelete: handleAsyncAction(handleDelete),
            onInvalidSave: handleInvalidSave,
            onOpenDeleteDialogChange: setIsDeleteDialogOpen,
            onRefresh: handleRefresh,
            onSave: handleSave,
            overview,
            partialErrors: getVisiblePartialErrors(isConnected, [
              ...(instanceData.partialErrors ?? []),
              ...(overviewQuery.data?.partialErrors ?? []),
            ]),
            queryState: queryStates.databases,
            searchRoute,
            section,
            serverInfo,
          })
        : null}
    </ResourcePageState>
  );
}

export { BackendInstancePage };
