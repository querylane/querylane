"use client";

import { useDeferredValue, useState } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import type { SchemaSummary } from "@/features/data-explorer/catalog/items";
import { buildSchemaMapModel } from "@/features/data-explorer/schema/map/model";
import { SchemaMapCanvas } from "./canvas";
import { SchemaMapToolbar } from "./toolbar";
import { useSchemaMapCatalog } from "./use-map-catalog";
import { ALL_SCHEMAS } from "./view-settings";

const DEFAULT_ZOOM = 94;

const MIN_ZOOM = 60;

const MAX_ZOOM = 130;

const ZOOM_STEP = 8;

const ExplorerSchemaMap = ({
  activeSchemaName,
  databaseId,
  enabled,
  instanceId,
  onSelectTable,
  schemas,
}: {
  activeSchemaName: string;
  databaseId: string;
  enabled: boolean;
  instanceId: string;
  onSelectTable: (schemaName: string, tableName: string) => void;
  schemas: SchemaSummary[];
}) => {
  const [selectedSchema, setSelectedSchema] = useState(ALL_SCHEMAS);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);

  const catalog = useSchemaMapCatalog({
    databaseId,
    enabled,
    instanceId,
    schemas,
  });

  const filterSchema = selectedSchema || ALL_SCHEMAS;

  const model = buildSchemaMapModel({
    columnsByTable: catalog.columnsByTable,
    constraintsByTable: catalog.constraintsByTable,
    filter: { query: deferredQuery, schemaName: filterSchema },
    schemas,
    tables: catalog.tables,
    views: catalog.views,
  });

  const handleReset = () => {
    setQuery("");

    setSelectedSchema(ALL_SCHEMAS);

    setSelectedTable(null);

    setZoom(DEFAULT_ZOOM);
  };

  const resetZoom = () => {
    setZoom(DEFAULT_ZOOM);
  };

  const changeSchema = (schemaName: string) => {
    setSelectedSchema(schemaName);

    setSelectedTable(null);
  };

  const zoomIn = () => {
    setZoom((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP));
  };

  const zoomOut = () => {
    setZoom((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP));
  };

  return (
    <section
      aria-label={`Schema map for ${activeSchemaName}`}
      className="flex h-full min-h-[32rem] overflow-hidden rounded-xl border bg-background"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <SchemaMapToolbar
          databaseLabel={databaseId}
          model={model}
          onFit={resetZoom}
          onQueryChange={setQuery}
          onReset={handleReset}
          onSchemaChange={changeSchema}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          query={query}
          selectedSchema={filterSchema}
          zoom={zoom}
        />
        {catalog.errorCount > 0 ? (
          <Alert className="m-3 mb-0" variant="destructive">
            <AlertTitle>Some schema metadata could not load</AlertTitle>
            <AlertDescription>
              {catalog.errorCount.toLocaleString()} map requests failed. Loaded
              tables remain visible.
            </AlertDescription>
          </Alert>
        ) : null}
        {catalog.isLoading ? (
          <output
            aria-label="Loading schema map"
            className="flex min-h-[26rem] items-center justify-center text-muted-foreground"
          >
            Loading schema map…
          </output>
        ) : (
          <SchemaMapCanvas
            catalogTruncated={catalog.isTruncated}
            model={model}
            onOpenTable={onSelectTable}
            selectedTable={selectedTable}
            setSelectedTable={setSelectedTable}
            zoom={zoom}
          />
        )}
      </div>
    </section>
  );
};

export { ExplorerSchemaMap };
