import { lazy, Suspense } from "react";
import { InstanceActivityPage } from "@/components/console-pages/instance/activity/instance-activity-page";
import { InstanceDangerZoneSection } from "@/components/console-pages/instance/configuration/instance-danger-zone-section";
import { InstanceDeleteDialog } from "@/components/console-pages/instance/configuration/instance-delete-dialog";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import { InstanceOverviewContent } from "@/components/console-pages/instance/overview/overview-content";
import type { useInstanceAccess } from "@/components/console-pages/instance/page-access";
import { InstancePageHeader } from "@/components/console-pages/instance/page-header";
import type {
  DatabaseRow,
  InstanceSection,
  OverviewLiveData,
} from "@/components/console-pages/instance/page-types";
import { getLastRefreshedLabel } from "@/components/console-pages/instance/refresh-label";
import { ConfigManagedNotice } from "@/components/instance-connection/config-managed/notice";
import { AsyncSectionState } from "@/components/section-feedback/async-section-state";
import { AppInlineError } from "@/components/shell/errors/error-view";
import type { useDb } from "@/lib/database/context-state";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import type { DbConnectionStatus } from "@/lib/resources/connection-status";
import type { UrlTableSearchRoute } from "@/lib/routes/search-state";
import type { Status } from "@/protogen/google/rpc/status_pb";
import type {
  InstanceOverview,
  ServerInfo,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const InstanceConfigurationSection = lazy(async () => {
  const { InstanceConfigurationSection: Component } = await import(
    "@/components/console-pages/instance/configuration/instance-configuration-section"
  );

  return { default: Component };
});

const renderLoadedInstancePageContent = ({
  access,
  configFormResetKey,
  connectionStatus,
  databases,
  databasesUnavailable,
  dependencyError,
  deleteDisabledReason,
  deletePending,
  extensionsInstalledCount,
  formNotice,
  instance,
  instanceId,
  isConfigManaged,
  isDeleteDialogOpen,
  isInstanceMutationPending,
  isRefreshing,
  lastRefreshedAt,
  liveData,
  navigateToDatabase,
  onDelete,
  onInvalidSave,
  onOpenDeleteDialogChange,
  onRefresh,
  onSave,
  overview,
  partialErrors,
  queryState,
  searchRoute,
  section,
  serverInfo,
}: {
  access: ReturnType<typeof useInstanceAccess>;
  configFormResetKey: number;
  connectionStatus: DbConnectionStatus;
  databases: DatabaseRow[];
  databasesUnavailable: boolean;
  dependencyError: unknown;
  deleteDisabledReason: string | null;
  deletePending: boolean;
  extensionsInstalledCount: number | undefined;
  formNotice: { message: string; variant: "error" | "success" } | null;
  instance: InstanceRecord;
  instanceId: string;
  isConfigManaged: boolean;
  isDeleteDialogOpen: boolean;
  isInstanceMutationPending: boolean;
  isRefreshing: boolean;
  lastRefreshedAt: number;
  liveData: OverviewLiveData;
  navigateToDatabase: ReturnType<typeof useDb>["navigateToDatabase"];
  onDelete: () => void;
  onInvalidSave: Parameters<
    typeof InstanceConfigurationSection
  >[0]["onInvalidSave"];
  onOpenDeleteDialogChange: (open: boolean) => void;
  onRefresh: () => void;
  onSave: Parameters<typeof InstanceConfigurationSection>[0]["onSave"];
  overview: InstanceOverview | undefined;
  partialErrors: Status[];
  queryState: ReturnType<typeof useDb>["queryStates"]["databases"];
  searchRoute: UrlTableSearchRoute;
  section: InstanceSection;
  serverInfo: ServerInfo | undefined;
}) => {
  let sectionContent: React.ReactNode;

  if (section === "configuration") {
    const handleOpenDeleteDialog = () => {
      onOpenDeleteDialogChange(true);
    };

    sectionContent = (
      <>
        {isConfigManaged ? <ConfigManagedNotice /> : null}
        <Suspense
          fallback={
            <AsyncSectionState
              hasContent={false}
              isPending={true}
              loadingMessage="Loading configuration…"
            />
          }
        >
          <InstanceConfigurationSection
            canEdit={access.edit}
            formNotice={formNotice}
            instance={instance}
            isConfigManaged={isConfigManaged}
            key={`${instance.name}:${configFormResetKey}`}
            onInvalidSave={onInvalidSave}
            onSave={onSave}
            pending={isInstanceMutationPending}
          />
        </Suspense>
        {access.remove ? (
          <InstanceDangerZoneSection
            deleteDisabledReason={deleteDisabledReason}
            instanceDisplayName={instance.displayName}
            onDelete={handleOpenDeleteDialog}
            pending={isInstanceMutationPending}
          />
        ) : null}
      </>
    );
  } else if (section === "activity") {
    sectionContent = (
      <InstanceActivityPage
        activity={liveData.activity}
        connectionStatus={connectionStatus}
        lastRefreshedLabel={getLastRefreshedLabel(liveData.activityUpdatedAt)}
        lockStatistics={liveData.lockStatistics}
        onRefresh={onRefresh}
        partialErrors={liveData.activityPartialErrors}
        pending={liveData.activityPending}
        refreshing={liveData.activityRefreshing}
        searchRoute={searchRoute}
      />
    );
  } else {
    sectionContent = (
      <InstanceOverviewContent
        connectionStatus={connectionStatus}
        databases={databases}
        instance={instance}
        instanceId={instanceId}
        isUnavailable={databasesUnavailable}
        liveData={liveData}
        navigateToDatabase={navigateToDatabase}
        overview={overview}
        partialErrors={partialErrors}
        queryState={queryState}
        searchRoute={searchRoute}
        serverInfo={serverInfo}
      />
    );
  }

  const hasDependencyError = Boolean(dependencyError);

  const handleRetryInstance: () => undefined = () => {
    onRefresh();
  };

  return (
    <>
      <div className="flex flex-col gap-8">
        {hasDependencyError ? (
          <div className="space-y-2">
            <AppInlineError
              error={normalizeAppUiError(dependencyError, {
                area: "console.instance",
                source: "query",
              })}
              onRetry={handleRetryInstance}
            />
            <output className="block text-xs text-muted-foreground">
              Showing the last loaded data until refresh succeeds.
            </output>
          </div>
        ) : null}

        {section === "activity" ? null : (
          <InstancePageHeader
            connectionStatus={connectionStatus}
            databasesState={{
              count: databases.length,
              error: queryState.error ?? undefined,
              isPending: queryState.status === "pending",
              isUnavailable: databasesUnavailable,
            }}
            dependencyError={dependencyError}
            extensionsInstalledCount={extensionsInstalledCount}
            instance={instance}
            instanceId={instanceId}
            isConfigManaged={!access.edit}
            isRefreshing={isRefreshing}
            lastRefreshedAt={lastRefreshedAt}
            metricsResponse={liveData.metricsResponse}
            onRefresh={onRefresh}
            overview={overview}
            partialErrors={partialErrors}
            serverInfo={serverInfo}
            showStats={section !== "overview"}
          />
        )}

        {sectionContent}
      </div>

      <InstanceDeleteDialog
        instanceDisplayName={instance.displayName}
        instanceResourceName={instance.name}
        onConfirm={onDelete}
        onOpenChange={onOpenDeleteDialogChange}
        open={isDeleteDialogOpen}
        pending={deletePending}
      />
    </>
  );
};

export { renderLoadedInstancePageContent };
