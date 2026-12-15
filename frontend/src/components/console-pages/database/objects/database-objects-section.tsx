import type { LucideIcon } from "lucide-react";
import {
  Boxes,
  CalendarClock,
  Languages,
  ListOrdered,
  Puzzle,
  Radio,
  Server,
  Shapes,
  SquareFunction,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { Can, UnavailableNotice } from "@/components/access/permission-gate";
import type {
  OtherDatabaseObject,
  OtherObjectCategory,
} from "@/components/console-pages/database/objects/database-object-categories";
import { OBJECT_CATEGORIES } from "@/components/console-pages/database/objects/database-object-categories";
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
import { RetryActionButton } from "@/components/section-feedback/retry-action-button";
import { Button } from "@/components/ui/querylane/buttons/button";
import { usePermissions } from "@/hooks/api/console";
import {
  extensionsForDatabaseQueryInput,
  useListAllExtensionsQuery,
} from "@/hooks/api/extension";
import { Permission } from "@/protogen/querylane/authz/v1alpha1/authorization_pb";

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

const ViewAllButton = ({
  label,
  onOpen,
  total,
}: {
  label: string;
  onOpen: () => void;
  total: number;
}) => (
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

const ObjectCategoryCard = ({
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
}) => {
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);

  const handleOpenBrowse = () => {
    setIsBrowseOpen(true);
  };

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
        <ViewAllButton label={label} onOpen={handleOpenBrowse} total={total} />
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
};

const EXTENSIONS_ROW_LIMIT = 5;

const ExtensionsCard = ({ databaseId, instanceId }: DatabaseParams) => {
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);

  const {
    data,
    fetchStatus,
    refetch: handleRetryExtensions,
    status,
  } = useListAllExtensionsQuery(
    extensionsForDatabaseQueryInput({ databaseId, instanceId }),
    { refetchOnWindowFocus: false }
  );

  const installed = (data?.extensions ?? []).filter(
    (extension) => extension.installed
  );

  const visible = installed.slice(0, EXTENSIONS_ROW_LIMIT);

  const empty = data !== undefined && installed.length === 0;
  const loading = status === "pending" && fetchStatus === "fetching";
  const loadFailed = status === "error" && data === undefined;

  const handleOpenBrowse = () => {
    setIsBrowseOpen(true);
  };

  return (
    <OverviewCard>
      <OverviewCardHeader
        icon={Puzzle}
        meta={data ? String(installed.length) : undefined}
        title="Extensions"
      />
      <OverviewCardBody className="flex flex-col">
        {loading ? <CardLoadingRows label="Loading extensions" /> : null}
        {loadFailed ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-(length:--text-caption) text-muted-foreground">
              Failed to load extensions.
            </p>
            <RetryActionButton
              label="Retry"
              onRetry={handleRetryExtensions}
              size="xs"
              variant="outline"
            />
          </div>
        ) : null}
        {empty ? (
          <p className="py-2 text-(length:--text-caption) text-muted-foreground">
            No extensions are installed in this database.
          </p>
        ) : null}
        {visible.map((extension) => (
          <ExtensionRow extension={extension} key={extension.name} />
        ))}
      </OverviewCardBody>
      {installed.length > visible.length ? (
        <ViewAllButton
          label="Extensions"
          onOpen={handleOpenBrowse}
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
};

const ObjectsErrorCard = ({ onRetry }: { onRetry: () => Promise<unknown> }) => (
  <OverviewCard>
    <OverviewCardHeader icon={Boxes} title="Other objects" />
    <OverviewCardBody className="flex flex-col items-start gap-3">
      <p className="text-(length:--text-caption) text-muted-foreground">
        Failed to load other database objects.
      </p>
      <RetryActionButton
        label="Retry"
        onRetry={onRetry}
        size="xs"
        variant="outline"
      />
    </OverviewCardBody>
  </OverviewCard>
);

const ObjectsLoadingCard = () => (
  <OverviewCard>
    <OverviewCardHeader icon={Boxes} title="Other objects" />
    <OverviewCardBody>
      <CardLoadingRows label="Loading other database objects" />
    </OverviewCardBody>
  </OverviewCard>
);

const SqlObjectCategoryCards = ({ databaseId, instanceId }: DatabaseParams) => {
  const {
    data,
    error,
    fetchStatus,
    refetch: handleRetryObjects,
    status,
  } = useOtherDatabaseObjectsSummaryQuery({ databaseId, instanceId });

  if (error) {
    return <ObjectsErrorCard onRetry={handleRetryObjects} />;
  }

  if (status === "pending" && fetchStatus === "fetching") {
    return <ObjectsLoadingCard />;
  }

  return (
    <>
      {OBJECT_CATEGORIES.map((category) => {
        const categorySummary = data?.[category.key];

        if (!categorySummary || categorySummary.total === 0) {
          return null;
        }

        return (
          <ObjectCategoryCard
            category={category.key}
            key={category.key}
            label={category.label}
            objects={categorySummary.objects}
            params={{ databaseId, instanceId }}
            total={categorySummary.total}
          />
        );
      })}
    </>
  );
};

const DatabaseObjectsSection = (params: DatabaseParams) => {
  const { unavailableReason } = usePermissions();

  if (!(params.databaseId && params.instanceId)) {
    return null;
  }

  const sqlDenied = unavailableReason(
    Permission.SQL_QUERY,
    "Browsing other database objects"
  );

  const extensionsDenied = unavailableReason(
    Permission.EXTENSIONS_READ,
    "Browsing extensions"
  );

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
        <Can
          fallback={
            sqlDenied === undefined ? null : (
              <UnavailableNotice reason={sqlDenied} title="Other objects" />
            )
          }
          permission={Permission.SQL_QUERY}
        >
          <SqlObjectCategoryCards {...params} />
        </Can>
        <Can
          fallback={
            extensionsDenied === undefined ? null : (
              <UnavailableNotice reason={extensionsDenied} title="Extensions" />
            )
          }
          permission={Permission.EXTENSIONS_READ}
        >
          <ExtensionsCard {...params} />
        </Can>
      </div>
    </section>
  );
};

export { DatabaseObjectsSection };
