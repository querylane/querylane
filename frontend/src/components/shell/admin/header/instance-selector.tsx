import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { Lock, Monitor, Plus } from "lucide-react";
import { BreadcrumbDropdown } from "@/components/shell/admin/header/breadcrumb/dropdown";
import { getBreadcrumbQueryState } from "@/components/shell/admin/header/breadcrumb/query-state";
import type { ConnectionStatus } from "@/components/shell/admin/header/connection-status";
import { getConnectionStatusClass } from "@/components/shell/admin/header/connection-status";
import { buttonVariants } from "@/components/ui/buttons/variants";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/querylane/content/empty";
import { Spinner } from "@/components/ui/querylane/feedback/spinner";
import {
  CommandItem,
  CommandSeparator,
} from "@/components/ui/querylane/overlays/command/results";
import { OverflowAwareText } from "@/components/ui/querylane/overlays/overflow-tooltip";
import {
  useConfigManagedInstancesStatus,
  usePermissions,
} from "@/hooks/api/console";
import type { useDb } from "@/lib/database/context-state";
import { useCurrentRouteIds } from "@/lib/routes/ids";
import { handleNavigationResult } from "@/lib/routes/navigation-errors";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

const getConnectionStatusLabel = (status: ConnectionStatus) => {
  if (status === "connected") {
    return "Connected";
  }

  if (status === "error") {
    return "Connection error";
  }

  return "Disconnected";
};

const StatusDot = ({ status }: { status: ConnectionStatus }) => (
  <span
    className={cn(
      "size-2 shrink-0 rounded-full",
      getConnectionStatusClass(status)
    )}
    data-status={status}
  />
);

const HeaderStatusDot = ({ status }: { status: ConnectionStatus }) => {
  const label = getConnectionStatusLabel(status);

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div className="inline-flex" data-status={status}>
            <StatusDot status={status} />
          </div>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};

const InstanceSelectorEmptyState = ({
  canCreateInstance,
  listUnavailable,
}: {
  canCreateInstance: boolean;
  listUnavailable: string | null;
}) => (
  <Empty className="min-h-44" presentation="compact">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Monitor aria-hidden="true" />
      </EmptyMedia>
      <EmptyTitle>
        <h3>
          {listUnavailable === null
            ? "No instances found"
            : "Instances unavailable"}
        </h3>
      </EmptyTitle>
      <EmptyDescription>
        {listUnavailable ?? "Create an instance to connect Querylane."}
      </EmptyDescription>
    </EmptyHeader>
    {canCreateInstance ? (
      <EmptyContent>
        <Link
          className={cn(buttonVariants({ size: "sm" }), "w-fit")}
          to="/new-instance"
        >
          <Plus data-icon="inline-start" />
          Create instance
        </Link>
      </EmptyContent>
    ) : null}
  </Empty>
);

type DbInstance = ReturnType<typeof useDb>["instances"][number];

const InstanceCommandItem = ({
  close,
  instance,
  navigateToInstance,
  selected,
}: {
  close: () => void;
  instance: DbInstance;
  navigateToInstance: ReturnType<typeof useDb>["navigateToInstance"];
  selected: boolean;
}) => {
  const navigate = useNavigate({ from: "/" });

  const handleSelect = () => {
    if (instance.credentialsUnreadable) {
      handleNavigationResult(
        navigate({
          params: { instanceId: instance.id },
          to: "/instances/$instanceId/configuration",
        }),
        { area: "admin-header.recover-instance-credentials" }
      );

      close();

      return;
    }

    navigateToInstance(instance);

    close();
  };

  const statusClassName =
    instance.status === "error" ? "text-destructive" : "text-muted-foreground";

  return (
    <CommandItem
      data-checked={selected}
      onSelect={handleSelect}
      value={`${instance.name} ${instance.host}${instance.credentialsUnreadable ? " credentials need attention review credentials" : ""}`}
    >
      <StatusDot status={instance.status} />
      <div className="flex min-w-0 flex-1 flex-col">
        <OverflowAwareText className="min-w-0" presentation="resource">
          {instance.name}
        </OverflowAwareText>
        <OverflowAwareText
          className="min-w-0"
          presentation="resource-description"
        >
          {instance.host}:{instance.port}
        </OverflowAwareText>
        {instance.credentialsUnreadable ? (
          <>
            <span className="truncate text-xs text-destructive">
              Credentials need attention
            </span>
            <span className="truncate text-xs text-destructive underline underline-offset-2">
              Review credentials
            </span>
          </>
        ) : null}
        {!instance.credentialsUnreadable && instance.status !== "connected" ? (
          <span className={cn("truncate text-xs", statusClassName)}>
            {getConnectionStatusLabel(instance.status)}
          </span>
        ) : null}
      </div>
    </CommandItem>
  );
};

const RegisterInstanceCommand = ({
  close,
  hasInstances,
  isConfigManaged,
  isModeLoaded,
}: {
  close: () => void;
  hasInstances: boolean;
  isConfigManaged: boolean;
  isModeLoaded: boolean;
}) => {
  const navigate = useNavigate({ from: "/" });

  if (!hasInstances) {
    return isModeLoaded ? null : (
      <CommandItem
        aria-disabled={true}
        className="cursor-wait"
        presentation="secondary"
        value="register new instance loading"
      >
        <Spinner className="size-4" presentation="muted" />
        <span className="text-sm text-muted-foreground">
          Checking instance management
        </span>
      </CommandItem>
    );
  }

  if (!isModeLoaded) {
    return null;
  }

  if (isConfigManaged) {
    return (
      <Tooltip>
        <TooltipTrigger
          aria-label="Register instance"
          render={<div className="cursor-not-allowed" />}
        >
          <CommandItem
            disabled={true}
            presentation="secondary"
            value="register new instance config managed"
          >
            <Lock className="size-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              Register instance
            </span>
          </CommandItem>
        </TooltipTrigger>
        <TooltipContent side="right">
          Instances are managed via the server configuration file. Add them to
          your config and restart the server.
        </TooltipContent>
      </Tooltip>
    );
  }

  const registerInstance = () => {
    handleNavigationResult(navigate({ to: "/new-instance" }), {
      area: "admin-header.register-instance",
    });

    close();
  };

  return (
    <CommandItem onSelect={registerInstance} value="register new instance">
      <Plus className="size-4 text-muted-foreground" />
      <span className="text-sm text-muted-foreground">Register instance</span>
    </CommandItem>
  );
};

export const InstanceSelector = ({
  instances,
  navigateToInstance,
  queryState,
  selectedInstance,
}: {
  instances: ReturnType<typeof useDb>["instances"];
  navigateToInstance: ReturnType<typeof useDb>["navigateToInstance"];
  queryState: ReturnType<typeof useDb>["queryStates"]["instances"];
  selectedInstance: ReturnType<typeof useDb>["selectedInstance"];
}) => {
  const { isConfigManaged, isLoaded: isModeLoaded } =
    useConfigManagedInstancesStatus();

  const { instanceId } = useCurrentRouteIds();
  const { registrationDenied, unavailableReason } = usePermissions();
  const canCreate = !registrationDenied;

  const canRegister = isModeLoaded && !isConfigManaged && canCreate;

  const listUnavailable =
    unavailableReason(Permission.INSTANCES_READ, "Viewing instances") ??
    (queryState.status === "error" && !queryState.hasData
      ? "Could not load instances."
      : null);

  const breadcrumbState = getBreadcrumbQueryState(queryState);
  const hasInstances = instances.length > 0;

  return (
    <BreadcrumbDropdown
      contentWidth="instance"
      disabledReason={canRegister ? null : listUnavailable}
      emptyContent={
        <InstanceSelectorEmptyState
          canCreateInstance={canRegister}
          listUnavailable={listUnavailable}
        />
      }
      emptyResourceName="instances"
      label="Instance"
      loading={breadcrumbState.loading}
      loadingMessage="Loading instances…"
      placeholder="Select instance"
      refreshing={breadcrumbState.refreshing}
      triggerWidth="instance"
      value={selectedInstance?.name ?? instanceId ?? null}
      valuePrefix={
        selectedInstance ? (
          <HeaderStatusDot status={selectedInstance.status} />
        ) : null
      }
    >
      {(close) => (
        <>
          {instances.map((instance) => (
            <InstanceCommandItem
              close={close}
              instance={instance}
              key={instance.id}
              navigateToInstance={navigateToInstance}
              selected={selectedInstance?.id === instance.id}
            />
          ))}
          {canCreate || isConfigManaged ? (
            <>
              {hasInstances ? <CommandSeparator className="my-1" /> : null}
              <RegisterInstanceCommand
                close={close}
                hasInstances={hasInstances}
                isConfigManaged={isConfigManaged}
                isModeLoaded={isModeLoaded}
              />
            </>
          ) : null}
        </>
      )}
    </BreadcrumbDropdown>
  );
};
