import { Spinner } from "@/components/ui/feedback/spinner";
import { StatusIndicator } from "@/components/ui/feedback/status-indicator";
import { OverflowTooltip } from "@/components/ui/querylane/overlays/overflow-tooltip";
import type { JobExecutionStatus } from "@/lib/admin/ops";
import { formatRelativeTimestamp, shortReplicaId } from "@/lib/admin/ops";
import type { AdminRunnerExecution } from "@/protogen/querylane/console/v1alpha1/admin_pb";

const EMPTY_CELL = "—";

export const JobStatusCell = ({ status }: { status: JobExecutionStatus }) => {
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <Spinner className="size-3.5" />
        Running
      </span>
    );
  }

  if (status === "error") {
    return <StatusIndicator label="Error" status="error" />;
  }

  if (status === "ok") {
    return <StatusIndicator label="OK" status="connected" />;
  }

  return <StatusIndicator label="Pending" status="disconnected" />;
};

export const LeaseCell = ({
  execution,
}: {
  execution: AdminRunnerExecution;
}) => {
  const owner = execution.leaseOwner;

  if (!(execution.leaseHeld && owner)) {
    return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  }

  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-sm">
        {owner.hostname || "unknown host"}
      </span>
      <span className="font-mono text-xs text-muted-foreground">
        {shortReplicaId(owner.replicaId)} · expires{" "}
        {formatRelativeTimestamp(execution.leaseExpiresAt)}
      </span>
    </span>
  );
};

export const LastErrorCell = ({ lastError }: { lastError: string }) => {
  if (!lastError) {
    return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  }

  return (
    <OverflowTooltip className="block max-w-72" presentation="error">
      {lastError}
    </OverflowTooltip>
  );
};

export const RunnerNameCell = ({ runnerName }: { runnerName: string }) => (
  <span className="font-mono text-xs">{runnerName}</span>
);

export const TargetCell = ({ target }: { target: string }) => (
  <OverflowTooltip className="block max-w-64" presentation="identifier">
    {target}
  </OverflowTooltip>
);
