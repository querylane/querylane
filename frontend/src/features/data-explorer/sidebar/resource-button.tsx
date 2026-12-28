"use client";

import { cn } from "cn";
import type { ComponentType, SVGProps } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";
import type { CategoryKey } from "@/features/data-explorer/catalog/categories";
import type {
  ResourceItem,
  Selection,
} from "@/features/data-explorer/catalog/resource-selection";
import { highlightMatch } from "@/features/data-explorer/catalog/search-match";
import { MaterializedViewIcon } from "@/features/data-explorer/objects/icons";
import { preloadTableDetail } from "@/features/data-explorer/objects/lazy-table-detail";
import { canPreloadRouteCode } from "@/lib/routes/router-options";
import { isNonEmptyString } from "@/lib/value-guards";

const RESOURCE_ICON_CLASS =
  "@max-[14rem]/object-browser:hidden size-4 shrink-0";

const ResourceIcon = ({
  item,
  categoryIcon: CategoryIcon,
}: {
  item: ResourceItem;
  categoryIcon: ComponentType<SVGProps<SVGSVGElement>>;
}) =>
  item.objectType === "materialized" ? (
    <MaterializedViewIcon className={RESOURCE_ICON_CLASS} />
  ) : (
    <CategoryIcon className={RESOURCE_ICON_CLASS} />
  );

const ResourceMetadata = ({
  isItemSelected,
  item,
}: {
  isItemSelected: boolean;
  item: ResourceItem;
}) => {
  if (!(item.badge || isNonEmptyString(item.sizeLabel))) {
    return null;
  }

  return (
    <span className="ml-auto flex shrink-0 items-center gap-1.5">
      {item.badge ? (
        <span
          className={cn(
            "shrink-0 rounded border px-1.5 py-px font-mono tracking-wider text-(length:--text-micro) uppercase",
            item.badge.tone === "amber" &&
              "border-warning-400/40 bg-warning-500/10 text-warning-700 dark:text-warning-400",
            item.badge.tone === "blue" &&
              "border-info-400/40 bg-info-500/10 text-info-700 dark:text-info-400",
            item.badge.tone === "muted" &&
              "border-border bg-muted text-muted-foreground",
            item.badge.tone === "violet" &&
              "border-permission-400/40 bg-permission-500/10 text-permission-600 dark:text-permission-400"
          )}
        >
          {item.badge.label}
        </span>
      ) : null}
      {isNonEmptyString(item.sizeLabel) ? (
        <span
          className={cn(
            "w-16 text-right font-mono text-(length:--text-label-sm) tabular-nums @max-[15rem]/object-browser:hidden",
            isItemSelected ? "text-foreground/80" : "text-muted-foreground"
          )}
        >
          {item.sizeLabel}
        </span>
      ) : null}
    </span>
  );
};

export const ExplorerResourceButton = ({
  category,
  icon: Icon,
  item,
  onSelectResource,
  query,
  selection,
}: {
  category: CategoryKey;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  item: ResourceItem;
  onSelectResource: (category: CategoryKey, name: string) => void;
  query: string;
  selection: Selection;
}) => {
  const isItemSelected =
    selection.kind === "resource" &&
    selection.category === category &&
    selection.name === item.name;

  const selectResource = () => {
    onSelectResource(category, item.name);
  };

  const prepareResource = () => {
    if (
      selection.kind === "schema" &&
      category === "tables" &&
      canPreloadRouteCode()
    ) {
      preloadTableDetail();
    }
  };

  return (
    <Button
      className="h-[26px] w-full justify-start"
      data-selected={isItemSelected}
      onClick={selectResource}
      onFocus={prepareResource}
      onMouseEnter={prepareResource}
      onTouchStart={prepareResource}
      presentation="resource-row"
      title={item.name}
      variant="ghost"
    >
      <ResourceIcon categoryIcon={Icon} item={item} />
      <span className="min-w-0 flex-1 truncate text-left">
        {highlightMatch(item.name, query)}
      </span>
      <ResourceMetadata isItemSelected={isItemSelected} item={item} />
    </Button>
  );
};
