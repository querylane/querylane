"use client";

import { Maximize2, Minimize2, SlidersHorizontal } from "lucide-react";
import {
  ACCESS_MAP_FACET_FILTERS,
  type AccessMapFacetVisibility,
  type AccessMapVisibleFacet,
} from "@/components/console-pages/role/access-map/facet-visibility";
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
import type { VisualizationDirection } from "@/features/database-visualization/database-visualization-store";

function AccessMapCanvasActions({
  direction,
  hiddenFacetCount,
  isExpanded,
  onCollapse,
  onExpand,
  onLoadFullMap,
  onToggleDirection,
  onToggleFacet,
  visibleFacets,
}: {
  direction: VisualizationDirection;
  hiddenFacetCount: number;
  isExpanded: boolean;
  onCollapse: () => void;
  onExpand: () => void;
  onLoadFullMap: () => void;
  onToggleDirection: () => void;
  onToggleFacet: (facet: AccessMapVisibleFacet, visible: boolean) => void;
  visibleFacets: AccessMapFacetVisibility;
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
      <Button onClick={onLoadFullMap} size="sm" type="button" variant="outline">
        Load full map
      </Button>
      <Popover>
        <PopoverTrigger
          render={
            <Button size="sm" type="button" variant="outline">
              <SlidersHorizontal className="size-3.5" />
              Resource filters
              {hiddenFacetCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="rounded-full bg-muted px-1.5 font-mono text-(length:--text-micro) text-muted-foreground"
                >
                  {hiddenFacetCount}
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
            <PopoverTitle>Access filters</PopoverTitle>
            <PopoverDescription>
              Add or remove access facets from this role map.
            </PopoverDescription>
          </PopoverHeader>
          <MapFacetFilters
            filters={ACCESS_MAP_FACET_FILTERS}
            idPrefix="access-map-filter"
            onToggle={onToggleFacet}
            visibility={visibleFacets}
          />
        </PopoverContent>
      </Popover>
      <Button
        aria-label={isExpanded ? "Collapse access map" : "Expand access map"}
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

export { AccessMapCanvasActions };
