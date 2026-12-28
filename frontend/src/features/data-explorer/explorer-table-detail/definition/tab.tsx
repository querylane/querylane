import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import { RefreshCw, Terminal } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/buttons/button";
import { CopyIconButton } from "@/components/ui/buttons/copy-icon-button";
import { Card, CardContent } from "@/components/ui/querylane/content/card/card";
import {
  CardAction,
  CardHeader,
} from "@/components/ui/querylane/content/card/heading";
import {
  Alert,
  AlertDescription,
} from "@/components/ui/querylane/feedback/alert";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/querylane/layout/tabs";
import { BashSyntaxHighlight } from "@/components/ui/querylane/syntax/bash";
import {
  deriveDefinitionSections,
  formatQualifiedTableName,
} from "@/features/data-explorer/explorer-table-detail/definition/model";
import {
  formatColumnList,
  formatReferencedTable,
} from "@/features/data-explorer/explorer-table-detail/key-labels";
import { deriveMetadataToolbar } from "@/features/data-explorer/explorer-table-detail/metadata";
import { collectQueryErrors } from "@/features/data-explorer/explorer-table-detail/query-state";
import {
  TabError,
  TabSkeleton,
} from "@/features/data-explorer/explorer-table-detail/shared-ui";
import type {
  useListTablePoliciesQuery,
  useListTableTriggersQuery,
} from "@/hooks/api/table/behavior";
import type {
  useGetTablePartitionMetadataQuery,
  useListTableColumnsQuery,
  useListTableConstraintsQuery,
  useListTableIndexesQuery,
} from "@/hooks/api/table/structure";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { handleAsyncAction } from "@/lib/ui-action";
import type {
  Table_TableType,
  TableConstraint,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import { DefinitionSectionCard, ReferencedTablesCard } from "./cards";

const DefinitionSideCard = ({
  action,
  children,
  icon: Icon,
  title,
}: {
  action?: React.ReactNode;
  children: React.ReactNode;
  icon: LucideIcon;
  title: string;
}) => {
  const hasAction = Boolean(action);

  return (
    <Card className="min-w-0" presentation="flush" size="sm">
      <CardHeader presentation="definition">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          {title}
        </h2>
        {hasAction ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent presentation="compact">{children}</CardContent>
    </Card>
  );
};

const dependencyReferences = (constraints: TableConstraint[]) =>
  constraints.flatMap((constraint) => {
    if (constraint.referencedTable === "") {
      return [];
    }

    const target = formatReferencedTable(constraint.referencedTable);
    const sourceColumns = formatColumnList(constraint.columnNames);
    const targetColumns = formatColumnList(constraint.referencedColumnNames);

    return [
      `${sourceColumns} → ${target}${
        targetColumns === "—" ? "" : `(${targetColumns})`
      }`,
    ];
  });

const dumpCommand = ({
  databaseId,
  qualifiedTableName,
  tableName,
}: {
  databaseId: string;
  qualifiedTableName: string;
  tableName: string;
}) =>
  [
    'pg_dump -h "$POSTGRES_HOST" \\',
    `  -U "$POSTGRES_ROLE" -d "\${DATABASE_NAME:-${shellDoubleQuoteEscape(databaseId)}}" \\`,
    "  --schema-only --no-owner --no-privileges \\",
    `  --table=${shellSingleQuote(qualifiedTableName)} > ${shellSingleQuote(
      `${tableName}.sql`
    )}`,
  ].join("\n");

const DefinitionCommandStep = ({
  command,
  number,
  title,
}: {
  command: string;
  number: number;
  title: string;
}) => (
  <div className="max-w-full min-w-0 overflow-hidden rounded-lg border">
    <div className="flex items-center gap-2 border-b bg-muted/60 px-3 py-2">
      <span className="flex size-5 items-center justify-center rounded-full bg-muted-foreground/20 font-mono text-xs">
        {number}
      </span>
      <h3 className="text-xs font-medium">{title}</h3>
      <CopyIconButton
        ariaLabel={`Copy ${title.toLowerCase()} command`}
        className="ml-auto"
        value={command}
      />
    </div>
    <section
      aria-label={`${title} command`}
      className="max-w-full overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <pre className="min-h-14 w-max min-w-full bg-transparent p-3 font-mono text-xs leading-relaxed whitespace-pre">
        <BashSyntaxHighlight code={command} />
      </pre>
    </section>
  </div>
);

const ReproduceLocallyCard = ({
  command,
  databaseId,
  schemaName,
  tableName,
}: {
  command: string;
  databaseId: string;
  schemaName: string;
  tableName: string;
}) => {
  const createDatabaseCommand = `createdb -h localhost "\${DATABASE_NAME:-${shellDoubleQuoteEscape(databaseId)}}"`;
  const dumpFileName = `${tableName}.sql`;

  const restoreCommand = [
    `psql -h localhost -d "\${DATABASE_NAME:-${shellDoubleQuoteEscape(databaseId)}}" \\`,
    `  -f ${shellSingleQuote(dumpFileName)}`,
  ].join("\n");

  const allSteps = [
    "export POSTGRES_HOST='your-host'",
    "export POSTGRES_ROLE='your-role'",
    `export DATABASE_NAME=${shellSingleQuote(databaseId)}`,
    "",
    command,
    "",
    createDatabaseCommand,
    "",
    restoreCommand,
  ].join("\n");

  return (
    <DefinitionSideCard
      action={
        <CopyIconButton
          ariaLabel="Copy all steps"
          size="sm"
          value={allSteps}
          variant="outline"
        >
          Copy all steps
        </CopyIconButton>
      }
      icon={Terminal}
      title="Reproduce locally"
    >
      <div className="min-w-0 space-y-3">
        <Tabs defaultValue="table">
          <TabsList
            aria-label="Reproduction scope"
            className="grid w-full grid-cols-3"
          >
            <TabsTrigger
              className="min-w-0"
              presentation="truncated"
              value="table"
            >
              {tableName}
            </TabsTrigger>
            <TabsTrigger
              className="min-w-0"
              presentation="truncated"
              value="schema"
            >
              {schemaName}
            </TabsTrigger>
            <TabsTrigger
              className="min-w-0"
              presentation="truncated"
              value="database"
            >
              {databaseId}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex min-h-8 items-center rounded-lg border bg-background px-3 py-1.5 text-sm">
          <span>Template: pg_dump, schema only (SQL)</span>
        </div>
        <DefinitionCommandStep
          command={command}
          number={1}
          title="Dump schema only"
        />
        <DefinitionCommandStep
          command={createDatabaseCommand}
          number={2}
          title="Create a local database"
        />
        <DefinitionCommandStep
          command={restoreCommand}
          number={3}
          title="Restore"
        />
        <Alert presentation="compact">
          <AlertDescription presentation="compact">
            Related foreign key targets are not included with --table; dump the
            schema scope if you need them.
          </AlertDescription>
        </Alert>
      </div>
    </DefinitionSideCard>
  );
};

const shellSingleQuote = (value: string) =>
  `'${value.replaceAll("'", "'\"'\"'")}'`;

const shellDoubleQuoteEscape = (value: string) =>
  value.replaceAll(/(?<capture1>[\\"$`])/gu, "\\$1");

const DefinitionTab = ({
  columnsQuery,
  constraintsQuery,
  databaseId,
  indexesQuery,
  partitionMetadataQuery,
  policiesQuery,
  schemaName,
  tableComment,
  tableName,
  tableType,
  triggersQuery,
}: {
  columnsQuery: ReturnType<typeof useListTableColumnsQuery>;
  constraintsQuery: ReturnType<typeof useListTableConstraintsQuery>;
  databaseId: string;
  indexesQuery: ReturnType<typeof useListTableIndexesQuery>;
  partitionMetadataQuery: ReturnType<typeof useGetTablePartitionMetadataQuery>;
  policiesQuery: ReturnType<typeof useListTablePoliciesQuery>;
  schemaName: string;
  tableComment: string;
  tableName: string;
  tableType: Table_TableType;
  triggersQuery: ReturnType<typeof useListTableTriggersQuery>;
}) => {
  const { refetch: refetchColumns } = columnsQuery;
  const { refetch: refetchConstraints } = constraintsQuery;
  const { refetch: refetchIndexes } = indexesQuery;
  const { refetch: refetchPartitionMetadata } = partitionMetadataQuery;
  const { refetch: refetchPolicies } = policiesQuery;
  const { refetch: refetchTriggers } = triggersQuery;

  const refreshDefinitionOnOpen = function refreshDefinitionOnOpen() {
    handleAsyncAction(
      async () =>
        await Promise.all([
          refetchColumns(),
          refetchConstraints(),
          refetchIndexes(),
          refetchPartitionMetadata(),
          refetchPolicies(),
          refetchTriggers(),
        ])
    )();
  };

  useEffect(refreshDefinitionOnOpen, [
    refetchColumns,
    refetchConstraints,
    refetchIndexes,
    refetchPartitionMetadata,
    refetchPolicies,
    refetchTriggers,
  ]);

  const toolbar = deriveMetadataToolbar([
    columnsQuery,
    constraintsQuery,
    indexesQuery,
    partitionMetadataQuery,
    policiesQuery,
    triggersQuery,
  ]);

  const isRefreshSpinning = useMinimumSpin(toolbar.isRefreshing);

  const errors = collectQueryErrors(
    {
      endpoint: "ListTableColumns",
      label: "Columns",
      query: columnsQuery,
    },
    {
      endpoint: "ListTableConstraints",
      label: "Constraints",
      query: constraintsQuery,
    },
    {
      endpoint: "ListTableIndexes",
      label: "Indexes",
      query: indexesQuery,
    },
    {
      endpoint: "GetTablePartitionMetadata",
      label: "Partitions",
      query: partitionMetadataQuery,
    },
    {
      endpoint: "ListTablePolicies",
      label: "Policies",
      query: policiesQuery,
    },
    {
      endpoint: "ListTableTriggers",
      label: "Triggers",
      query: triggersQuery,
    }
  );

  const blockingErrors = columnsQuery.data
    ? []
    : errors.filter((queryError) => queryError.label === "Columns");

  if (blockingErrors.length > 0) {
    return (
      <TabError
        errors={blockingErrors}
        onRetry={toolbar.handleRetry}
        tab="definition"
      />
    );
  }

  if (!columnsQuery.data || columnsQuery.isLoading) {
    return <TabSkeleton />;
  }

  const constraints = constraintsQuery.data?.constraints ?? [];
  const indexes = indexesQuery.data?.indexes ?? [];
  const policies = policiesQuery.data?.policies ?? [];
  const triggers = triggersQuery.data?.triggers ?? [];
  const qualifiedTableName = formatQualifiedTableName(schemaName, tableName);

  const sections = deriveDefinitionSections({
    columns: columnsQuery.data.columns,
    constraints,
    indexes,
    partitionMetadata: partitionMetadataQuery.data?.partitionMetadata,
    policies,
    qualifiedTableName,
    tableComment,
    tableType,
    triggers,
  });

  const references = dependencyReferences(constraints);

  const command = dumpCommand({
    databaseId,
    qualifiedTableName,
    tableName,
  });

  return (
    <div className="min-w-0 space-y-4">
      {errors.length > 0 ? (
        <TabError
          errors={errors}
          onRetry={toolbar.handleRetry}
          tab="definition"
        />
      ) : null}
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>Schema document</span>
        <span aria-hidden="true">·</span>
        <span>
          generated live from{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-foreground">
            pg_catalog
          </code>
        </span>
        <span aria-hidden="true">·</span>
        <span>{toolbar.lastFetchedLabel}</span>
        <div className="ml-auto shrink-0">
          <Button
            disabled={toolbar.isRefreshing}
            onClick={handleAsyncAction(toolbar.handleRefresh)}
            size="sm"
            type="button"
            variant="outline"
          >
            <RefreshCw
              aria-hidden="true"
              className={cn(
                "size-3.5",
                isRefreshSpinning && "animate-spin motion-reduce:animate-none"
              )}
              data-icon="inline-start"
            />
            Refresh
          </Button>
        </div>
      </div>
      {sections.map((section) => (
        <DefinitionSectionCard key={section.id} section={section} />
      ))}
      <ReferencedTablesCard references={references} />
      <ReproduceLocallyCard
        command={command}
        databaseId={databaseId}
        schemaName={schemaName}
        tableName={tableName}
      />
      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Definition is generated from pg_catalog on each visit; Querylane never
        stores or mutates schema.
      </p>
    </div>
  );
};

export { DefinitionTab };
