import { Link } from "@tanstack/react-router";
import { Check, Database as DatabaseIcon } from "lucide-react";
import { CardLoadingRows } from "@/components/console-pages/database/overview/overview-measures";
import { INSTANCE_ROUTE } from "@/components/console-pages/database/overview/overview-routes";
import { StatusChip } from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
} from "@/components/console-pages/layout/overview-kit";
import { OVERVIEW_FOOTER_LINK_CLASS } from "@/components/console-pages/layout/overview-kit-classes";
import { parseResourceLeafId } from "@/lib/resources/parse";
import { cn } from "@/lib/utils";
import type { Database } from "@/protogen/querylane/console/v1alpha1/database_pb";

const DATABASE_ROUTE = "/instances/$instanceId/databases/$databaseId" as const;

const MAX_DATABASE_ROWS = 8;

function OtherDatabaseRow({
  database,
  instanceId,
  isCurrent,
}: {
  database: Database;
  instanceId: string;
  isCurrent: boolean;
}) {
  return (
    <Link
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "-mx-2 flex min-h-9 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        isCurrent && "bg-muted/60"
      )}
      params={{
        databaseId: parseResourceLeafId(database.name),
        instanceId,
      }}
      to={DATABASE_ROUTE}
    >
      <DatabaseIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-muted-foreground"
      />
      <code className="min-w-0 flex-1 truncate font-mono font-medium text-(length:--text-caption) text-foreground">
        {database.displayName}
      </code>
      {database.isSystemDatabase ? (
        <StatusChip tone="muted">System</StatusChip>
      ) : null}
      {isCurrent ? (
        <Check
          aria-hidden="true"
          className="size-3.5 shrink-0 text-foreground"
        />
      ) : null}
    </Link>
  );
}

function OtherDatabasesCard({
  className,
  currentDatabaseId,
  databases,
  instanceId,
  isPending,
}: {
  className?: string;
  currentDatabaseId: string;
  databases: Database[];
  instanceId: string;
  isPending: boolean;
}) {
  const visible = databases.slice(0, MAX_DATABASE_ROWS);
  const overflow = databases.length - visible.length;

  return (
    <OverviewCard className={className}>
      <OverviewCardHeader
        icon={DatabaseIcon}
        meta={isPending ? undefined : String(databases.length)}
        title="Databases on this instance"
      />
      <OverviewCardBody>
        {isPending ? (
          <CardLoadingRows label="Loading databases" />
        ) : (
          <div className="flex flex-col">
            {visible.map((database) => (
              <OtherDatabaseRow
                database={database}
                instanceId={instanceId}
                isCurrent={
                  parseResourceLeafId(database.name) === currentDatabaseId
                }
                key={database.name}
              />
            ))}
          </div>
        )}
      </OverviewCardBody>
      {overflow > 0 ? (
        <Link
          className={OVERVIEW_FOOTER_LINK_CLASS}
          params={{ instanceId }}
          to={INSTANCE_ROUTE}
        >
          <OverviewFooterLinkContent>
            {overflow} more on this instance
          </OverviewFooterLinkContent>
        </Link>
      ) : null}
    </OverviewCard>
  );
}

export { OtherDatabasesCard };
