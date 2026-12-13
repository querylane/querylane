import {
  Boxes,
  CalendarClock,
  Languages,
  ListOrdered,
  type LucideIcon,
  Puzzle,
  Radio,
  Server,
  Shapes,
  SquareFunction,
  Zap,
} from "lucide-react";
import { useState } from "react";
import type { OtherObjectsSummary } from "@/components/console-pages/database/objects/catalog-fetchers";
import {
  OBJECT_CATEGORIES,
  type OtherDatabaseObject,
  type OtherObjectCategory,
} from "@/components/console-pages/database/objects/database-object-categories";
import {
  ExtensionRow,
  ObjectRow,
} from "@/components/console-pages/database/objects/database-object-rows";
import {
  CategoryBrowseDialog,
  ExtensionsBrowseDialog,
} from "@/components/console-pages/database/objects/database-objects-browse-dialog";
import { useOtherDatabaseObjectsSummaryQuery } from "@/components/console-pages/database/objects/other-database-objects-query";
import { CardLoadingRows } from "@/components/console-pages/database/overview/overview-measures";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
  OverviewFooterLinkContent,
} from "@/components/console-pages/layout/overview-kit";
import { Button } from "@/components/querylane-ui/buttons/button";
import { RetryActionButton } from "@/components/section-feedback/retry-action-button";
import type { Extension } from "@/protogen/querylane/console/v1alpha1/extension_pb";

interface DatabaseParams {
  databaseId: string;
  instanceId: string;
}

const CATEGORY_ICONS: Partial<Record<OtherObjectCategory, LucideIcon>> = {
  collations: Languages,
  cronJobs: CalendarClock,
  eventTriggers: Zap,
  fdwServers: Server,
  replication: Radio,
  routines: SquareFunction,
  sequences: ListOrdered,
  types: Shapes,
};

function ViewAllButton({
  label,
  onOpen,
  total,
}: {
  label: string;
  onOpen: () => void;
  total: number;
}) {
  return (
    <Button
      aria-label={`View all ${total} ${label.toLowerCase()}`}
      onClick={onOpen}
      presentation="overview-footer"
      type="button"
      variant="ghost"
    >
      <OverviewFooterLinkContent>View all {total}</OverviewFooterLinkContent>
    </Button>
  );
}

function ObjectCategoryCard({
  category,
  label,
  objects,
  params,
  total,
}: {
  category: OtherObjectCategory;
  label: string;
  objects: OtherDatabaseObject[];
  params: DatabaseParams;
  total: number;
}) {
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);

  return (
    <OverviewCard>
      <OverviewCardHeader
        icon={CATEGORY_ICONS[category] ?? Boxes}
        meta={total.toLocaleString()}
        title={label}
      />
      <OverviewCardBody className="flex flex-col">
        {objects.map((object) => (
          <ObjectRow
            key={`${object.category}:${object.name}`}
            object={object}
          />
        ))}
      </OverviewCardBody>
      {total > objects.length ? (
        <ViewAllButton
          label={label}
          onOpen={() => {
            setIsBrowseOpen(true);
          }}
          total={total}
        />
      ) : null}
      {isBrowseOpen ? (
        <CategoryBrowseDialog
          category={category}
          databaseId={params.databaseId}
          instanceId={params.instanceId}
          label={label}
          onOpenChange={setIsBrowseOpen}
          open={isBrowseOpen}
          total={total}
        />
      ) : null}
    </OverviewCard>
  );
}

const EXTENSIONS_ROW_LIMIT = 5;

function ExtensionsCard({
  extensions,
  isPending,
}: {
  extensions: Extension[];
  isPending: boolean;
}) {
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);
  const installed = extensions.filter((extension) => extension.installed);
  const visible = installed.slice(0, EXTENSIONS_ROW_LIMIT);

  const emptyText =
    installed.length === 0 && !isPending
      ? "No extensions are installed in this database."
      : null;

  return (
    <OverviewCard>
      <OverviewCardHeader
        icon={Puzzle}
        meta={isPending ? undefined : String(installed.length)}
        title="Extensions"
      />
      <OverviewCardBody className="flex flex-col">
        {isPending ? <CardLoadingRows label="Loading extensions" /> : null}
        {emptyText ? (
          <p className="py-2 text-(length:--text-caption) text-muted-foreground">
            {emptyText}
          </p>
        ) : null}
        {visible.map((extension) => (
          <ExtensionRow extension={extension} key={extension.name} />
        ))}
      </OverviewCardBody>
      {installed.length > visible.length ? (
        <ViewAllButton
          label="Extensions"
          onOpen={() => {
            setIsBrowseOpen(true);
          }}
          total={installed.length}
        />
      ) : null}
      {isBrowseOpen ? (
        <ExtensionsBrowseDialog
          extensions={installed}
          onOpenChange={setIsBrowseOpen}
          open={isBrowseOpen}
        />
      ) : null}
    </OverviewCard>
  );
}

interface DatabaseObjectsPanelProps {
  error?: unknown;
  extensions: Extension[];
  extensionsPending: boolean;
  isLoading: boolean;
  onRetry?: (() => Promise<unknown>) | undefined;
  params: DatabaseParams;
  summary: OtherObjectsSummary;
}

function ObjectsErrorCard({
  onRetry,
}: {
  onRetry?: (() => Promise<unknown>) | undefined;
}) {
  return (
    <OverviewCard>
      <OverviewCardHeader icon={Boxes} title="Other objects" />
      <OverviewCardBody className="flex flex-col items-start gap-3">
        <p className="text-(length:--text-caption) text-muted-foreground">
          Failed to load other database objects.
        </p>
        {onRetry ? (
          <RetryActionButton
            label="Retry"
            onRetry={onRetry}
            size="xs"
            variant="outline"
          />
        ) : null}
      </OverviewCardBody>
    </OverviewCard>
  );
}

function ObjectsLoadingCard() {
  return (
    <OverviewCard>
      <OverviewCardHeader icon={Boxes} title="Other objects" />
      <OverviewCardBody>
        <CardLoadingRows label="Loading other database objects" />
      </OverviewCardBody>
    </OverviewCard>
  );
}

function CategoryCards({
  error,
  isLoading,
  params,
  summary,
  onRetry,
}: {
  error: unknown;
  isLoading: boolean;
  onRetry?: (() => Promise<unknown>) | undefined;
  params: DatabaseParams;
  summary: OtherObjectsSummary;
}) {
  if (Boolean(error)) {
    return <ObjectsErrorCard onRetry={onRetry} />;
  }

  if (isLoading) {
    return <ObjectsLoadingCard />;
  }

  return (
    <>
      {OBJECT_CATEGORIES.map((category) => {
        const categorySummary = summary[category.key];

        if (!categorySummary || categorySummary.total === 0) {
          return null;
        }

        return (
          <ObjectCategoryCard
            category={category.key}
            key={category.key}
            label={category.label}
            objects={categorySummary.objects}
            params={params}
            total={categorySummary.total}
          />
        );
      })}
    </>
  );
}

function DatabaseObjectsPanel({
  error,
  extensions,
  extensionsPending,
  isLoading,
  onRetry,
  params,
  summary,
}: DatabaseObjectsPanelProps) {
  return (
    <section className="mt-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 className="text-sm font-medium text-foreground">
          Database objects
        </h2>
        <p className="text-(length:--text-caption) text-muted-foreground">
          Scoped to this database; roles and tablespaces live at the instance
          level.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <CategoryCards
          error={error}
          isLoading={isLoading}
          onRetry={onRetry}
          params={params}
          summary={summary}
        />
        <ExtensionsCard extensions={extensions} isPending={extensionsPending} />
      </div>
    </section>
  );
}

function DatabaseObjectsSection({
  databaseId,
  extensions,
  extensionsPending,
  instanceId,
}: {
  databaseId: string;
  extensions: Extension[];
  extensionsPending: boolean;
  instanceId: string;
}) {
  const query = useOtherDatabaseObjectsSummaryQuery({ databaseId, instanceId });

  return (
    <DatabaseObjectsPanel
      error={query.error}
      extensions={extensions}
      extensionsPending={extensionsPending}
      isLoading={query.isLoading}
      onRetry={() => query.refetch()}
      params={{ databaseId, instanceId }}
      summary={query.data ?? {}}
    />
  );
}

export { DatabaseObjectsPanel, DatabaseObjectsSection };
