"use client";

import { Expand, Minus, Network, Plus, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Badge } from "@/components/ui/querylane/content/badge";
import { Input } from "@/components/ui/querylane/forms/input";
import { DataTableFacetedFilter } from "@/components/ui/tables/data-table/facet-filter";
import type { buildSchemaMapModel } from "@/features/data-explorer/schema/map/model";

import { ALL_SCHEMAS } from "./view-settings";

const SchemaMapToolbar = ({
  databaseLabel,
  model,
  onFit,
  onQueryChange,
  onReset,
  onSchemaChange,
  onZoomIn,
  onZoomOut,
  query,
  selectedSchema,
  zoom,
}: {
  databaseLabel: string;
  model: ReturnType<typeof buildSchemaMapModel>;
  onFit: () => void;
  onQueryChange: (query: string) => void;
  onReset: () => void;
  onSchemaChange: (schemaName: string) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  query: string;
  selectedSchema: string;
  zoom: number;
}) => {
  const changeSchemaFilter = (values: string[]) => {
    onSchemaChange(values[0] ?? ALL_SCHEMAS);
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2">
      <div className="mr-1 flex items-center gap-2">
        <Network aria-hidden="true" className="size-4 text-primary" />
        <h2 className="text-base font-semibold tracking-tight">Schema map</h2>
        <Badge className="h-5" presentation="identifier" variant="outline">
          {databaseLabel}
        </Badge>
      </div>
      <DataTableFacetedFilter
        onSelectedValuesChange={changeSchemaFilter}
        options={model.schemaOptions}
        searchPlaceholder="Find a schema…"
        selectedValues={selectedSchema === ALL_SCHEMAS ? [] : [selectedSchema]}
        singleSelect={true}
        title="Schema"
      />
      <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:w-72">
          <Search
            aria-hidden="true"
            className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Find a table"
            className="h-8"
            onValueChange={onQueryChange}
            placeholder="Find a table…"
            presentation="search"
            type="search"
            value={query}
          />
        </div>
        <div className="flex h-8 items-center overflow-hidden rounded-md border">
          <Button
            aria-label="Zoom out"
            className="h-8"
            onClick={onZoomOut}
            presentation="segmented"
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <Minus aria-hidden="true" className="size-4" />
          </Button>
          <span className="w-12 text-center font-mono text-xs text-muted-foreground">
            {zoom}%
          </span>
          <Button
            aria-label="Zoom in"
            className="h-8"
            onClick={onZoomIn}
            presentation="segmented"
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <Plus aria-hidden="true" className="size-4" />
          </Button>
        </div>
        <Button
          className="h-8"
          onClick={onFit}
          size="sm"
          type="button"
          variant="outline"
        >
          <Expand aria-hidden="true" className="size-4" />
          Fit
        </Button>
        <Button
          className="h-8"
          onClick={onReset}
          size="sm"
          type="button"
          variant="outline"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          Reset
        </Button>
      </div>
    </div>
  );
};

export { SchemaMapToolbar };
