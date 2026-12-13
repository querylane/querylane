import { Maximize2, Minimize2, SlidersHorizontal } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/querylane-ui/overlays/popover";
import { MapFacetFilters } from "@/components/resource-controls/map-facet-filters";
import { Button } from "@/components/ui/buttons/button";
import type { VisualizationDirection } from "../database-visualization-store";
import {
  DATABASE_MAP_NODE_FILTERS,
  type DatabaseMapNodeVisibility,
  type DatabaseMapVisibleNodeKind,
} from "./visibility";

function DatabaseMapCanvasActions({
  direction,
  hiddenNodeKindCount,
  isExpanded,
  isFullMapActive,
  isSelectedSchemaActive,
  onCollapse,
  onExpand,
  onShowCurrentSchema,
  onShowFullMap,
  onShowAllNodeKinds,
  onToggleDirection,
  onToggleNodeKind,
  visibleNodeKinds,
}: {
  direction: VisualizationDirection;
  hiddenNodeKindCount: number;
  isExpanded: boolean;
  isFullMapActive: boolean;
  isSelectedSchemaActive: boolean;
  onCollapse: () => void;
  onExpand: () => void;
  onShowCurrentSchema: () => void;
  onShowFullMap: () => void;
  onShowAllNodeKinds: () => void;
  onToggleDirection: () => void;
  onToggleNodeKind: (
    kind: DatabaseMapVisibleNodeKind,
    visible: boolean
  ) => void;
  visibleNodeKinds: DatabaseMapNodeVisibility;
}) {
  return (
    <div className="flex max-w-[min(82vw,720px)] flex-wrap gap-2">
      <Button
        onClick={onToggleDirection}
        size="sm"
        type="button"
        variant="outline"
      >
        Switch to {direction === "LR" ? "vertical" : "horizontal"}
      </Button>
      <div
        className="inline-flex items-center gap-0.5 rounded-md bg-muted/40 p-0.5"
        data-querylane-slot="button-group"
      >
        <Button
          aria-pressed={isSelectedSchemaActive}
          onClick={onShowCurrentSchema}
          size="sm"
          type="button"
          variant={isSelectedSchemaActive ? "secondary" : "ghost"}
        >
          Current schema
        </Button>
        <Button
          aria-pressed={isFullMapActive}
          onClick={onShowFullMap}
          size="sm"
          type="button"
          variant={isFullMapActive ? "secondary" : "ghost"}
        >
          Full map
        </Button>
      </div>
      <Popover>
        <PopoverTrigger
          render={
            <Button size="sm" type="button" variant="outline">
              <SlidersHorizontal className="size-3.5" />
              Resource filters
              {hiddenNodeKindCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="rounded-full bg-muted px-1.5 font-mono text-(length:--text-micro) text-muted-foreground"
                >
                  {hiddenNodeKindCount}
                </span>
              ) : null}
            </Button>
          }
        />
        <PopoverContent
          align="end"
          className="w-80 max-w-[calc(100vw-2rem)]"
          presentation="compact"
        >
          <PopoverHeader>
            <PopoverTitle>Resource filters</PopoverTitle>
            <PopoverDescription>
              Add or remove database resource types from this map.
            </PopoverDescription>
          </PopoverHeader>
          <MapFacetFilters
            filters={DATABASE_MAP_NODE_FILTERS}
            idPrefix="database-map-filter"
            onToggle={onToggleNodeKind}
            visibility={visibleNodeKinds}
          />
          <Button
            disabled={hiddenNodeKindCount === 0}
            onClick={onShowAllNodeKinds}
            size="sm"
            type="button"
            variant="outline"
          >
            Show all resources
          </Button>
        </PopoverContent>
      </Popover>
      <Button
        aria-label={
          isExpanded ? "Collapse database map" : "Expand database map"
        }
        onClick={isExpanded ? onCollapse : onExpand}
        size="sm"
        type="button"
        variant="outline"
      >
        {isExpanded ? (
          <>
            <Minimize2 className="size-3.5" />
            Collapse
          </>
        ) : (
          <>
            <Maximize2 className="size-3.5" />
            Expand
          </>
        )}
      </Button>
    </div>
  );
}

export { DatabaseMapCanvasActions };
