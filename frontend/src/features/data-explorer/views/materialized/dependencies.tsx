import { Link } from "@tanstack/react-router";
import { Eye, TriangleExclamationPoint } from "lucide-react";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { Button } from "@/components/ui/buttons/button";
import { buttonVariants } from "@/components/ui/buttons/variants";
import { Badge } from "@/components/ui/content/badge";
import { Spinner } from "@/components/ui/feedback/spinner";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/querylane/feedback/alert";
import type { DataExplorerSearch } from "@/features/data-explorer/data-explorer-route-search";
import { TabSkeleton } from "@/features/data-explorer/explorer-table-detail/shared-ui";
import type { useListViewDependenciesQuery } from "@/hooks/api/view/queries";
import { tryParseRelationQualifiedName } from "@/lib/resources/parse";
import { handleAsyncAction } from "@/lib/ui-action";
import type { ViewDependency } from "@/protogen/querylane/console/v1alpha1/view_pb";
import {
  ViewDependency_Direction,
  ViewDependency_RelationType,
} from "@/protogen/querylane/console/v1alpha1/view_pb";

const dependencyDirectionLabel = (direction: ViewDependency_Direction) => {
  switch (direction) {
    case ViewDependency_Direction.UPSTREAM: {
      return "Upstream";
    }
    case ViewDependency_Direction.DOWNSTREAM: {
      return "Downstream";
    }
    case ViewDependency_Direction.UNSPECIFIED: {
      return "Dependency";
    }
    default: {
      return "Dependency";
    }
  }
};

const dependencyTypeLabel = (relationType: ViewDependency_RelationType) => {
  switch (relationType) {
    case ViewDependency_RelationType.TABLE: {
      return "Table";
    }
    case ViewDependency_RelationType.VIEW: {
      return "View";
    }
    case ViewDependency_RelationType.MATERIALIZED_VIEW: {
      return "Materialized view";
    }
    case ViewDependency_RelationType.FOREIGN_TABLE: {
      return "Foreign table";
    }
    case ViewDependency_RelationType.PARTITIONED_TABLE: {
      return "Partitioned table";
    }
    case ViewDependency_RelationType.UNSPECIFIED: {
      return "Relation";
    }
    default: {
      return "Relation";
    }
  }
};

const DependencyLink = ({
  databaseId,
  dependency,
  instanceId,
}: {
  databaseId: string | undefined;
  dependency: ViewDependency;
  instanceId: string | undefined;
}) => {
  const target = tryParseRelationQualifiedName(dependency.relation);

  const label = target
    ? `${target.schema}.${target.relation}`
    : `${dependency.schemaName}.${dependency.displayName}`;

  const category = dependency.relation.includes("/views/") ? "views" : "tables";

  const contents = (
    <>
      <span className="min-w-0 truncate font-mono">{label}</span>
      <Badge variant="outline">
        {dependencyTypeLabel(dependency.relationType)}
      </Badge>
      <Badge variant="secondary">
        {dependencyDirectionLabel(dependency.direction)}
      </Badge>
    </>
  );

  if (
    !(
      target &&
      typeof databaseId === "string" &&
      databaseId.length > 0 &&
      typeof instanceId === "string" &&
      instanceId.length > 0
    )
  ) {
    return (
      <div className="flex min-w-0 items-center gap-2 rounded-md border px-3 py-2 text-sm">
        {contents}
      </div>
    );
  }

  const searchForDependency = (previous: DataExplorerSearch) => ({
    ...previous,
    category,
    name: target.relation,
    schema: target.schema,
    tab: undefined,
  });

  return (
    <Link
      className={buttonVariants({
        className:
          "h-auto min-h-9 w-full min-w-0 justify-start gap-2 whitespace-normal",
        variant: "outline",
      })}
      params={{ databaseId, instanceId }}
      search={searchForDependency}
      to="/instances/$instanceId/databases/$databaseId/explorer"
    >
      {contents}
    </Link>
  );
};

const DependenciesTab = ({
  databaseId,
  instanceId,
  query,
}: {
  databaseId: string | undefined;
  instanceId: string | undefined;
  query: ReturnType<typeof useListViewDependenciesQuery>;
}) => {
  if (query.error && !query.data) {
    const retryDependencies = () => {
      handleAsyncAction(async () => await query.refetch())();
    };

    return (
      <Alert variant="destructive">
        <TriangleExclamationPoint />
        <AlertTitle>Could not load dependencies</AlertTitle>
        <AlertDescription presentation="stacked">
          <p>{query.error.message}</p>
          <Button
            onClick={retryDependencies}
            size="sm"
            type="button"
            variant="outline"
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!query.data || query.isLoading) {
    return <TabSkeleton />;
  }

  const dependencies = query.data.pages.flatMap(
    (page) => page.viewDependencies
  );

  if (dependencies.length === 0) {
    return (
      <EmptyStatePanel
        description="PostgreSQL did not report direct upstream or downstream relations."
        icon={Eye}
        title="No direct dependencies"
      />
    );
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        {dependencies.map((dependency) => (
          <DependencyLink
            databaseId={databaseId}
            dependency={dependency}
            instanceId={instanceId}
            key={dependency.name}
          />
        ))}
      </div>
      {query.error ? (
        <Alert variant="destructive">
          <TriangleExclamationPoint />
          <AlertTitle>Could not load more dependencies</AlertTitle>
          <AlertDescription>{query.error.message}</AlertDescription>
        </Alert>
      ) : null}
      {query.hasNextPage ? (
        <Button
          disabled={query.isFetchingNextPage}
          onClick={handleAsyncAction(async () => await query.fetchNextPage())}
          type="button"
          variant="outline"
        >
          {query.isFetchingNextPage ? <Spinner /> : null}
          Load more dependencies
        </Button>
      ) : null}
    </div>
  );
};

export { DependenciesTab };
