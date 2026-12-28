import { useState } from "react";
import { AdminSectionError } from "@/components/admin-ops/admin-section-error";
import {
  JobStatusCell,
  LastErrorCell,
  LeaseCell,
  RunnerNameCell,
  TargetCell,
} from "@/components/admin-ops/job-queue-columns";
import { SectionCard } from "@/components/console-pages/layout/console-layout";
import { AsyncSectionState } from "@/components/section-feedback/async-section-state";
import { Button } from "@/components/ui/buttons/button";
import { SelectItem } from "@/components/ui/forms/select/options";
import { SelectContent } from "@/components/ui/forms/select/popup";
import {
  Select,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/forms/select/select";
import { DataTable } from "@/components/ui/tables/data-table/data-table";
import type { DataTableColumnDef } from "@/components/ui/tables/data-table/model";
import { useAdminRunnerExecutionsInfiniteQuery } from "@/hooks/api/admin";
import {
  deriveJobExecutionStatus,
  formatRelativeTimestamp,
} from "@/lib/admin/ops";
import {
  ALL_RUNNERS_FILTER_VALUE,
  buildRunnerFilter,
  KNOWN_RUNNER_NAMES,
} from "@/lib/admin/runner-filter";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import type { AdminRunnerExecution } from "@/protogen/querylane/console/v1alpha1/admin_pb";

const JOB_QUEUE_COLUMNS: DataTableColumnDef<AdminRunnerExecution>[] = [
  {
    cell: ({ row }) => (
      <JobStatusCell status={deriveJobExecutionStatus(row.original)} />
    ),
    header: "Status",
    id: "status",
  },
  {
    accessorKey: "runnerName",
    cell: ({ row }) => <RunnerNameCell runnerName={row.original.runnerName} />,
    header: "Runner",
    id: "runnerName",
  },
  {
    accessorKey: "target",
    cell: ({ row }) => <TargetCell target={row.original.target} />,
    header: "Target",
    id: "target",
  },
  {
    cell: ({ row }) => <LeaseCell execution={row.original} />,
    header: "Lease",
    id: "lease",
  },
  {
    accessorKey: "lastSuccessAt",
    cell: ({ row }) => formatRelativeTimestamp(row.original.lastSuccessAt),
    header: "Last success",
    id: "lastSuccessAt",
  },
  {
    accessorKey: "lastFinishedAt",
    cell: ({ row }) => formatRelativeTimestamp(row.original.lastFinishedAt),
    header: "Last finished",
    id: "lastFinishedAt",
  },
  {
    accessorKey: "lastError",
    cell: ({ row }) => <LastErrorCell lastError={row.original.lastError} />,
    header: "Last error",
    id: "lastError",
  },
];

const RunnerFilterSelect = ({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) => {
  const label = value === ALL_RUNNERS_FILTER_VALUE ? "All runners" : value;

  const changeRunner = (next: string | null) => {
    if (isNonEmptyString(next)) {
      onChange(next);
    }
  };

  return (
    <Select onValueChange={changeRunner} value={value}>
      <SelectTrigger aria-label="Filter by runner" className="h-8 w-56">
        <SelectValue>{label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_RUNNERS_FILTER_VALUE}>All runners</SelectItem>
        {KNOWN_RUNNER_NAMES.map((runnerName) => (
          <SelectItem key={runnerName} value={runnerName}>
            {runnerName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export const JobQueueSection = () => {
  const [selectedRunner, setSelectedRunner] = useState<string>(
    ALL_RUNNERS_FILTER_VALUE
  );

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isPending,
    isSuccess,
    refetch,
  } = useAdminRunnerExecutionsInfiniteQuery(buildRunnerFilter(selectedRunner));

  const executions = isSuccess
    ? data.pages.flatMap((page) => page.runnerExecutions)
    : [];

  return (
    <SectionCard
      description="The distributed job queue behind metrics collection: one row per runner and target, with lease ownership from the fleet's shared bookkeeping. Start here when metrics are missing."
      title="Job queue"
    >
      {error ? (
        <AdminSectionError
          area="admin-job-queue"
          error={error}
          onRetry={refetch}
        />
      ) : (
        <AsyncSectionState
          hasContent={isSuccess}
          isPending={isPending}
          loadingMessage="Loading job queue…"
        >
          <div className="space-y-3">
            <DataTable
              columns={JOB_QUEUE_COLUMNS}
              data={executions}
              emptyResourceName="runner executions"
              tableKey="admin-job-queue"
              toolbarFilters={
                <RunnerFilterSelect
                  onChange={setSelectedRunner}
                  value={selectedRunner}
                />
              }
            />
            {hasNextPage ? (
              <Button
                disabled={isFetchingNextPage}
                onClick={handleAsyncAction(async () => await fetchNextPage())}
                size="sm"
                variant="outline"
              >
                {isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            ) : null}
          </div>
        </AsyncSectionState>
      )}
    </SectionCard>
  );
};
