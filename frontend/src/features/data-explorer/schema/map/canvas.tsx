"use client";

import { cn } from "cn";
import { Network, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { EmptyStatePanel } from "@/components/section-feedback/empty-state-panel";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Badge } from "@/components/ui/querylane/content/badge";
import type {
  SchemaMapNode,
  SchemaMapViewNode,
} from "@/features/data-explorer/schema/map/geometry";
import {
  NODE_WIDTH,
  VIEW_NODE_WIDTH,
} from "@/features/data-explorer/schema/map/layout";
import type { buildSchemaMapModel } from "@/features/data-explorer/schema/map/model";
import type { SchemaMapTone } from "@/features/data-explorer/schema/map/palette";
import styles from "./explorer-schema-map.module.css";
import { PERCENT_SCALE } from "./view-settings";

const HULL_LABEL_OFFSET_X = 18;

const HULL_LABEL_GAP_Y = 10;

const MINIMAP_WIDTH = 132;

const MINIMAP_HEIGHT = 92;

const MINIMAP_NODE_RADIUS = 4;

const EDGE_STROKE_WIDTH = 1.5;

const SELECTED_EDGE_STROKE_WIDTH = 2;

const TONE_CLASSES: Record<
  SchemaMapTone,
  {
    dot: string;
    edge: string;
    fill: string;
    ring: string;
    stroke: string;
    text: string;
  }
> = {
  "chart-1": {
    dot: "bg-chart-1",
    edge: "stroke-chart-1",
    fill: "fill-chart-1/5",
    ring: "ring-chart-1/25",
    stroke: "stroke-chart-1/45",
    text: "text-chart-1",
  },
  "chart-2": {
    dot: "bg-chart-2",
    edge: "stroke-chart-2",
    fill: "fill-chart-2/5",
    ring: "ring-chart-2/25",
    stroke: "stroke-chart-2/45",
    text: "text-chart-2",
  },
  "chart-4": {
    dot: "bg-chart-4",
    edge: "stroke-chart-4",
    fill: "fill-chart-4/5",
    ring: "ring-chart-4/25",
    stroke: "stroke-chart-4/45",
    text: "text-chart-4",
  },
  "chart-5": {
    dot: "bg-chart-5",
    edge: "stroke-chart-5",
    fill: "fill-chart-5/5",
    ring: "ring-chart-5/25",
    stroke: "stroke-chart-5/45",
    text: "text-chart-5",
  },
  success: {
    dot: "bg-success",
    edge: "stroke-success",
    fill: "fill-success/5",
    ring: "ring-success/25",
    stroke: "stroke-success/45",
    text: "text-success",
  },
};

const columnDescription = (column: SchemaMapNode["columns"][number]) => {
  const labels = [`${column.name}: ${column.type}`];

  if (column.isPrimaryKey) {
    labels.push("primary key");
  }

  if (column.isForeignKey) {
    labels.push("foreign key");
  }

  return labels.join(", ");
};

const ColumnRow = ({
  column,
}: {
  column: SchemaMapNode["columns"][number];
}) => {
  const sharedKey = column.isPrimaryKey && column.isForeignKey;

  return (
    <span
      className="flex h-6 items-center justify-between gap-3 px-3 font-mono text-xs"
      title={columnDescription(column)}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{column.name}</span>
        {column.isPrimaryKey ? (
          <Badge
            className="h-4 shrink-0"
            presentation="schema-warning"
            variant="secondary"
          >
            {sharedKey ? "PK" : "PRIMARY KEY"}
          </Badge>
        ) : null}
        {column.isForeignKey ? (
          <Badge
            className="h-4 shrink-0"
            presentation="schema-info"
            variant="secondary"
          >
            {sharedKey ? "FK" : "FOREIGN KEY"}
          </Badge>
        ) : null}
      </span>
      <span
        className={cn(
          "shrink-0 truncate text-muted-foreground",
          column.isForeignKey || column.isPrimaryKey ? "max-w-16" : "max-w-32"
        )}
      >
        {column.type}
      </span>
    </span>
  );
};

const TableNode = ({
  node,
  onOpen,
  onSelect,
  selected,
}: {
  node: SchemaMapNode;
  onOpen: () => void;
  onSelect: () => void;
  selected: boolean;
}) => {
  const tone = TONE_CLASSES[node.tone];

  const openTableOnEnter = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();

      onOpen();
    }
  };

  return (
    <foreignObject
      className="overflow-visible"
      height={node.height}
      width={NODE_WIDTH}
      x={node.x}
      y={node.y}
    >
      <Button
        aria-description={node.columns.map(columnDescription).join("; ")}
        aria-label={`${node.schemaName}.${node.name}`}
        className="size-full flex-col items-stretch justify-start overflow-hidden text-left"
        data-selected={selected}
        graphTone={node.tone}
        onClick={onSelect}
        onDoubleClick={onOpen}
        onKeyDown={openTableOnEnter}
        presentation="schema-node"
        type="button"
        variant="ghost"
      >
        <span className="flex h-9 items-center gap-2 border-b bg-muted px-3">
          <span className={cn("size-2 rounded-full", tone.dot)} />
          <span className="min-w-0 truncate font-mono font-semibold text-(length:--text-caption)">
            {node.name}
          </span>
          <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
            {node.rowLabel}
          </span>
        </span>
        <span className="block py-1">
          {node.columns.length > 0 ? (
            node.columns.map((column) => (
              <ColumnRow column={column} key={column.name} />
            ))
          ) : (
            <span className="block p-3 text-xs text-muted-foreground">
              No columns found.
            </span>
          )}
          {node.truncatedColumnCount > 0 ? (
            <span className="block px-3 font-mono text-xs text-muted-foreground">
              + {node.truncatedColumnCount.toLocaleString()} more
            </span>
          ) : null}
        </span>
      </Button>
    </foreignObject>
  );
};

const ViewNode = ({ node }: { node: SchemaMapViewNode }) => {
  const tone = TONE_CLASSES[node.tone];

  return (
    <foreignObject
      height={node.height}
      width={VIEW_NODE_WIDTH}
      x={node.x}
      y={node.y}
    >
      <div className="h-full rounded-xl border border-dashed bg-muted/30 p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-sm", tone.dot)} />
          <span className="min-w-0 truncate font-mono text-xs font-semibold">
            {node.name}
          </span>
          <Badge
            className="ml-auto h-4"
            presentation="compact"
            variant="outline"
          >
            View
          </Badge>
        </div>
        <p className="mt-2 line-clamp-2 font-mono text-xs text-muted-foreground">
          {node.definitionLabel}
        </p>
      </div>
    </foreignObject>
  );
};

const SchemaMapMinimap = ({
  model,
}: {
  model: ReturnType<typeof buildSchemaMapModel>;
}) => (
  <div
    aria-hidden="true"
    className="absolute right-3 bottom-3 rounded-lg border bg-background/85 p-2 shadow-sm backdrop-blur"
  >
    <svg
      className="block"
      height={MINIMAP_HEIGHT}
      viewBox={model.viewBox}
      width={MINIMAP_WIDTH}
    >
      <title>Schema map minimap</title>
      {model.hulls.map((hull) => (
        <rect
          className={cn(
            TONE_CLASSES[hull.tone].fill,
            TONE_CLASSES[hull.tone].stroke
          )}
          height={hull.height}
          key={hull.label}
          rx={MINIMAP_NODE_RADIUS}
          strokeDasharray="7 7"
          strokeWidth={2}
          width={hull.width}
          x={hull.x}
          y={hull.y}
        />
      ))}
      {model.nodes.map((node) => (
        <rect
          className="fill-muted-foreground/45"
          height={node.height}
          key={node.id}
          rx={MINIMAP_NODE_RADIUS}
          width={NODE_WIDTH}
          x={node.x}
          y={node.y}
        />
      ))}
      {model.viewNodes.map((node) => (
        <rect
          className="fill-muted-foreground/25"
          height={node.height}
          key={node.id}
          rx={MINIMAP_NODE_RADIUS}
          width={VIEW_NODE_WIDTH}
          x={node.x}
          y={node.y}
        />
      ))}
    </svg>
  </div>
);

const SchemaMapCanvas = ({
  catalogTruncated,
  model,
  onOpenTable,
  selectedTable,
  setSelectedTable,
  zoom,
}: {
  catalogTruncated: boolean;
  model: ReturnType<typeof buildSchemaMapModel>;
  onOpenTable: (schemaName: string, tableName: string) => void;
  selectedTable: string | null;
  setSelectedTable: (tableId: string | null) => void;
  zoom: number;
}) => {
  const { canvas } = styles;
  const renderedWidth = Math.round(model.worldWidth * (zoom / PERCENT_SCALE));
  const renderedHeight = Math.round(model.worldHeight * (zoom / PERCENT_SCALE));

  const activeNode =
    model.nodes.find((node) => node.id === selectedTable) ?? null;

  if (model.nodes.length === 0 && model.viewNodes.length === 0) {
    return (
      <div className="flex min-h-[26rem] items-center justify-center p-8">
        <EmptyStatePanel className="min-h-56" icon={Network}>
          No tables match this schema map filter.
        </EmptyStatePanel>
      </div>
    );
  }

  const openActiveTable = () => {
    if (activeNode) {
      onOpenTable(activeNode.schemaName, activeNode.name);
    }
  };

  const clearSelectedTable = () => {
    setSelectedTable(null);
  };

  return (
    <section
      aria-label="Schema relationship map"
      className={cn(
        "relative min-h-0 flex-1 overflow-auto bg-background",
        canvas
      )}
    >
      <svg
        className="block"
        data-testid="schema-map-canvas"
        height={renderedHeight}
        role="presentation"
        viewBox={model.viewBox}
        width={renderedWidth}
      >
        <title>Schema relationship map canvas</title>
        {model.hulls.map((hull) => (
          <g key={hull.label}>
            <rect
              className={cn(
                TONE_CLASSES[hull.tone].fill,
                TONE_CLASSES[hull.tone].stroke
              )}
              height={hull.height}
              rx={18}
              strokeDasharray="7 7"
              strokeWidth={2}
              width={hull.width}
              x={hull.x}
              y={hull.y}
            />
            <text
              className={cn(
                "fill-current stroke-background font-mono font-semibold text-(length:--text-xs)",
                TONE_CLASSES[hull.tone].text
              )}
              paintOrder="stroke"
              strokeLinejoin="round"
              strokeWidth={6}
              x={hull.x + HULL_LABEL_OFFSET_X}
              y={hull.y - HULL_LABEL_GAP_Y}
            >
              {hull.label}
            </text>
          </g>
        ))}
        {model.edges.map((edge) => {
          const isConnected =
            selectedTable !== null &&
            (edge.source === selectedTable || edge.target === selectedTable);

          const isDimmed = selectedTable !== null && !isConnected;

          return (
            <svg
              aria-label={`${edge.fromLabel} references ${edge.toLabel}`}
              className="overflow-visible"
              key={edge.id}
              role="img"
              viewBox={model.viewBox}
            >
              <path
                className={cn(
                  TONE_CLASSES[edge.tone].edge,
                  selectedTable === null && "opacity-50",
                  isConnected && cn(styles["connected-edge"], "opacity-95"),
                  isDimmed && "opacity-10"
                )}
                d={edge.d}
                fill="none"
                strokeDasharray={isConnected ? "7 5" : undefined}
                strokeLinecap="round"
                strokeWidth={
                  isConnected ? SELECTED_EDGE_STROKE_WIDTH : EDGE_STROKE_WIDTH
                }
              />
            </svg>
          );
        })}
        {model.viewNodes.map((node) => (
          <ViewNode key={node.id} node={node} />
        ))}
        {model.nodes.map((node) => {
          const openNodeTable = () => {
            onOpenTable(node.schemaName, node.name);
          };

          const selectNodeTable = () => {
            setSelectedTable(node.id);
          };

          return (
            <TableNode
              key={node.id}
              node={node}
              onOpen={openNodeTable}
              onSelect={selectNodeTable}
              selected={selectedTable === node.id}
            />
          );
        })}
      </svg>
      <SchemaMapMinimap model={model} />
      {activeNode ? (
        <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-popover px-3 py-1.5 text-sm shadow-md">
          <span className="font-mono font-semibold">
            {activeNode.schemaName}.{activeNode.name}
          </span>
          <span className="text-muted-foreground">
            {activeNode.rowLabel} rows
          </span>
          <Button
            onClick={openActiveTable}
            size="sm"
            type="button"
            variant="outline"
          >
            Open data
          </Button>
          <Button
            aria-label="Clear selected table"
            onClick={clearSelectedTable}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      ) : null}
      {catalogTruncated ? (
        <p className="absolute right-3 bottom-28 rounded-lg border bg-background/90 px-3 py-2 text-xs text-muted-foreground shadow-sm">
          Some schemas have more objects. This map shows the first loaded page.
        </p>
      ) : null}
    </section>
  );
};

export { SchemaMapCanvas };
