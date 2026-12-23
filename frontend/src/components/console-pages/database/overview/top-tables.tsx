import { Link } from "@tanstack/react-router";
import { Layers, Table2 } from "lucide-react";
import type { ComponentType } from "react";
import { CardLoadingRows } from "@/components/console-pages/database/overview/overview-measures";
import type { ExplorerParams } from "@/components/console-pages/database/overview/overview-routes";
import { EXPLORER_ROUTE } from "@/components/console-pages/database/overview/overview-routes";
import { InlineMeter } from "@/components/console-pages/layout/metric-display";
import {
  OverviewCard,
  OverviewCardBody,
  OverviewCardHeader,
} from "@/components/console-pages/layout/overview-kit";
import type { CatalogObject } from "@/hooks/api/database/catalog/model";
import { formatBytes } from "@/lib/resources/format";

const OBJECT_KIND_ICONS: Record<
  CatalogObject["kind"],
  ComponentType<{ className?: string }>
> = {
  table: Table2,
  view: Layers,
};

const TopTableRow = ({
  maxBytes,
  object,
  params,
}: {
  maxBytes: number;
  object: CatalogObject;
  params: ExplorerParams;
}) => {
  const KindIcon = OBJECT_KIND_ICONS[object.kind];

  return (
    <Link
      className="-mx-2 flex flex-col gap-1.5 rounded-lg p-2 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      params={params}
      search={{
        category: object.kind === "view" ? "views" : "tables",
        name: object.objectId,
        schema: object.schemaId,
      }}
      to={EXPLORER_ROUTE}
    >
      <span className="flex items-center gap-2.5">
        <KindIcon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        <code className="min-w-0 flex-1 truncate font-mono text-(length:--text-caption)">
          <span className="text-muted-foreground">{object.schemaId}.</span>
          <span className="font-medium text-foreground">{object.objectId}</span>
        </code>
        <span className="shrink-0 font-medium text-(length:--text-caption) text-foreground tabular-nums">
          {formatBytes(object.sizeBytes)}
        </span>
      </span>
      <InlineMeter
        className="ml-6"
        fillClassName="bg-chart-1/50"
        max={maxBytes}
        value={Number(object.sizeBytes)}
      />
    </Link>
  );
};

const TopTablesBody = ({
  isPending,
  objects,
  params,
  partial,
}: {
  isPending: boolean;
  objects: CatalogObject[];
  params: ExplorerParams;
  partial: boolean;
}) => {
  if (isPending) {
    return <CardLoadingRows label="Loading objects" />;
  }

  if (objects.length === 0) {
    return (
      <p className="text-(length:--text-caption) text-muted-foreground">
        {partial
          ? "No user tables or views appear in this catalog sample."
          : "No user tables or views found."}
      </p>
    );
  }

  const maxBytes = Math.max(0, ...objects.map((o) => Number(o.sizeBytes)));

  return (
    <div className="flex flex-col">
      {objects.map((object) => (
        <TopTableRow
          key={object.name}
          maxBytes={maxBytes}
          object={object}
          params={params}
        />
      ))}
    </div>
  );
};

const TopTablesCard = ({
  className,
  isPending,
  objects,
  params,
  partial,
}: {
  className?: string;
  isPending: boolean;
  objects: CatalogObject[];
  params: ExplorerParams;
  partial: boolean;
}) => {
  let meta: string | undefined;

  if (!isPending) {
    meta = partial ? "partial sample" : "by size";
  }

  return (
    <OverviewCard className={className}>
      <OverviewCardHeader icon={Table2} meta={meta} title="Largest tables" />
      <OverviewCardBody>
        <TopTablesBody
          isPending={isPending}
          objects={objects}
          params={params}
          partial={partial}
        />
      </OverviewCardBody>
    </OverviewCard>
  );
};

export { TopTablesCard };
