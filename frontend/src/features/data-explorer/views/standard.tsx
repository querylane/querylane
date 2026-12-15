import { Eye } from "lucide-react";
import { useState } from "react";
import { Can } from "@/components/access/permission-gate";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { SqlNotices } from "@/components/sql/sql-notices";
import { Button } from "@/components/ui/buttons/button";
import { Badge } from "@/components/ui/content/badge";
import { Card, CardContent } from "@/components/ui/content/card/card";
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/content/card/heading";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/querylane/feedback/alert";
import {
  databaseResourceNameFromView,
  formatViewSqlIdentifier,
  queryShapeFromDefinition,
  runnableViewDefinition,
  sourceRelationsFromDefinition,
} from "@/features/data-explorer/explorer-view-detail-model";
import { OBJECT_DETAIL_PANEL_PADDED_CLASS } from "@/features/data-explorer/objects/detail-panel-classes";
import { useExplainQuery } from "@/hooks/api/sql";
import { handleAsyncAction } from "@/lib/ui-action";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";
import { ExplainQueryRequest_Format } from "@/protogen/querylane/console/v1alpha1/sql_pb";
import type { View } from "@/protogen/querylane/console/v1alpha1/view_pb";
import { DefinitionCard } from "./definition-card";

const PurposeCard = ({ view }: { view: View }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle>
        <h2>Purpose</h2>
      </CardTitle>
      <CardDescription>Catalog comment for this view.</CardDescription>
    </CardHeader>
    <CardContent>
      <p className="text-sm">
        {view.comment ||
          "No comment is saved for this view. Use the SQL definition below to understand its intent."}
      </p>
    </CardContent>
  </Card>
);

const SourceRelationsCard = ({ definition }: { definition: string }) => {
  const sources = sourceRelationsFromDefinition(definition);

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>Source relations</h2>
        </CardTitle>
        <CardDescription>
          Relations referenced by FROM and JOIN.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sources.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {sources.map((source) => (
              <Badge key={source} variant="secondary">
                {source}
              </Badge>
            ))}
          </div>
        ) : (
          <EmptyStatePanel
            className="min-h-24"
            icon={Eye}
            presentation="panel-compact"
          >
            No source relations could be inferred from the definition.
          </EmptyStatePanel>
        )}
      </CardContent>
    </Card>
  );
};

const QueryShapeCard = ({ definition }: { definition: string }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle>
        <h2>Query shape</h2>
      </CardTitle>
      <CardDescription>What this view does to matching rows.</CardDescription>
    </CardHeader>
    <CardContent>
      <div className="flex flex-wrap gap-2">
        {queryShapeFromDefinition(definition).map((label) => (
          <Badge key={label} variant="outline">
            {label}
          </Badge>
        ))}
      </div>
    </CardContent>
  </Card>
);

const hasVisibleSqlNotice = (notices: readonly string[]) =>
  notices.some((notice) => notice.trim().length > 0);

const ViewNoticeCheck = ({
  view,
  viewName,
}: {
  view: View;
  viewName: string;
}) => {
  const [enabled, setEnabled] = useState(false);
  const parent = databaseResourceNameFromView(view);
  const statement = `SELECT * FROM ${formatViewSqlIdentifier(view, viewName)}`;

  const noticesQuery = useExplainQuery(
    {
      format: ExplainQueryRequest_Format.TEXT,
      parent,
      statement,
    },
    {
      enabled,
      refetchOnWindowFocus: false,
      retry: false,
    }
  );

  const notices = noticesQuery.data?.notices ?? [];
  const hasVisibleNotices = hasVisibleSqlNotice(notices);

  if (!parent) {
    return null;
  }

  const checkForNotices = () => {
    if (enabled) {
      handleAsyncAction(async () => await noticesQuery.refetch())();

      return;
    }

    setEnabled(true);
  };

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">Database notices</p>
          <p className="text-muted-foreground">
            Run a read-only view plan check and show PostgreSQL notices returned
            by the SQL service.
          </p>
        </div>
        <Button
          disabled={noticesQuery.isFetching}
          onClick={checkForNotices}
          type="button"
          variant="outline"
        >
          {enabled ? "Refresh database notices" : "Check database notices"}
        </Button>
      </div>
      {enabled && noticesQuery.error ? (
        <Alert variant="destructive">
          <AlertTitle>Could not check database notices</AlertTitle>
          <AlertDescription>
            Querylane could not fetch planner notices for this view.
          </AlertDescription>
        </Alert>
      ) : null}
      {enabled &&
      !noticesQuery.error &&
      !noticesQuery.isFetching &&
      !hasVisibleNotices ? (
        <p className="text-muted-foreground">No database notices returned.</p>
      ) : null}
      {enabled ? (
        <SqlNotices notices={notices} title="Returned notices" />
      ) : null}
    </div>
  );
};

const StandardViewContent = ({
  view,
  viewName,
}: {
  view: View;
  viewName: string;
}) => {
  const definition = view.definition.trim();

  const copyableDefinition = runnableViewDefinition({
    definition,
    view,
    viewName,
  });

  return (
    <div className={OBJECT_DETAIL_PANEL_PADDED_CLASS}>
      <div className="flex flex-col gap-5">
        <div className="grid gap-3 xl:grid-cols-3">
          <PurposeCard view={view} />
          <SourceRelationsCard definition={definition} />
          <QueryShapeCard definition={definition} />
        </div>
        <DefinitionCard definition={copyableDefinition} />
        <Can permission={Permission.SQL_EXPLAIN}>
          <Can permission={Permission.DIAGNOSTICS_READ}>
            <ViewNoticeCheck view={view} viewName={viewName} />
          </Can>
        </Can>
      </div>
    </div>
  );
};

export { StandardViewContent };
