import { cn } from "cn";
import { ArrowDownUp, GripVertical, Plus, X } from "lucide-react";
import type { CSSProperties, DragEvent } from "react";
import { useId, useState } from "react";
import type { SortColumn } from "react-data-grid";
import { DataGridPopoverContent } from "@/components/data-grid/table-data-grid/value/popover-content";
import { SelectValue } from "@/components/form-controls/select-extensions";
import { SelectItem } from "@/components/ui/forms/select/options";
import { Select } from "@/components/ui/forms/select/select";
import { Popover, PopoverTrigger } from "@/components/ui/overlays/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Badge } from "@/components/ui/querylane/content/badge";
import { SelectContent } from "@/components/ui/querylane/forms/select/popup";
import { SelectTrigger } from "@/components/ui/querylane/forms/select/select";
import { MAX_SORT_COLUMNS } from "@/features/data-explorer/table-data/use-table-data-controller";
import { isNonEmptyString } from "@/lib/value-guards";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const DRAG_DATA_KEY = "application/x-querylane-sort-index";
const MIN_SORT_COLUMN_WIDTH_CH = 12;
const MAX_SORT_COLUMN_WIDTH_CH = 26;
const SORT_COLUMN_WIDTH_PADDING_CH = 5;

type SortPopoverStyle = CSSProperties & {
  "--sort-column-select-width": string;
};

const handleSortDragOver = (event: DragEvent<HTMLButtonElement>) => {
  if (!event.dataTransfer.types.includes(DRAG_DATA_KEY)) {
    return;
  }

  event.preventDefault();

  event.dataTransfer.dropEffect = "move";
};

interface SortPopoverProps {
  columns: TableResultColumn[];
  onChange: (next: SortColumn[]) => void;
  popoverBoundary?: HTMLElement | null | undefined;
  sortColumns: SortColumn[];
}

const SortPopover = ({
  columns,
  onChange,
  popoverBoundary,
  sortColumns,
}: SortPopoverProps) => {
  const addSortDisabledReasonId = useId();
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const usedKeys = new Set(sortColumns.map((sort) => sort.columnKey));

  const availableColumns = columns.filter(
    (column) => !usedKeys.has(column.columnName)
  );

  const canAddMore =
    sortColumns.length < MAX_SORT_COLUMNS && availableColumns.length > 0;

  const addSortDisabledReason =
    sortColumns.length >= MAX_SORT_COLUMNS
      ? `You can sort by up to ${MAX_SORT_COLUMNS} columns.`
      : "Every available column is already sorted.";

  const longestSortedColumnNameLength = Math.max(
    ...sortColumns.map((sort) => sort.columnKey.length),
    MIN_SORT_COLUMN_WIDTH_CH - SORT_COLUMN_WIDTH_PADDING_CH
  );

  const columnSelectWidthCh = Math.min(
    Math.max(
      longestSortedColumnNameLength + SORT_COLUMN_WIDTH_PADDING_CH,
      MIN_SORT_COLUMN_WIDTH_CH
    ),
    MAX_SORT_COLUMN_WIDTH_CH
  );

  const popoverStyle: SortPopoverStyle = {
    "--sort-column-select-width": `${columnSelectWidthCh}ch`,
  };

  const updateAt = (index: number, next: SortColumn) => {
    const updated = [...sortColumns];

    updated[index] = next;

    onChange(updated);
  };

  const removeAt = (index: number) => {
    const updated = [...sortColumns];

    updated.splice(index, 1);

    onChange(updated);
  };

  const moveAt = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) {
      return;
    }

    const next = [...sortColumns];
    const [item] = next.splice(from, 1);

    if (!item) {
      return;
    }

    next.splice(to, 0, item);

    onChange(next);
  };

  const addColumn = (columnKey: string | null) => {
    if (!isNonEmptyString(columnKey)) {
      return;
    }

    onChange([
      ...sortColumns,
      {
        columnKey,
        direction: "ASC",
      },
    ]);
  };

  const addSortControl = (
    <Select disabled={!canAddMore} onValueChange={addColumn} value={null}>
      <SelectTrigger
        aria-describedby={canAddMore ? undefined : addSortDisabledReasonId}
        aria-label="Add sort column"
        className="w-full"
        size="sm"
      >
        <Plus className="size-3.5 text-muted-foreground" />
        <SelectValue placeholder="Add sort column" />
      </SelectTrigger>
      <SelectContent>
        {availableColumns.map((column) => (
          <SelectItem
            key={column.columnName}
            label={column.columnName}
            value={column.columnName}
          >
            <span className="flex w-full min-w-0">
              <span
                className="min-w-0 truncate font-mono text-xs"
                title={column.columnName}
              >
                {column.columnName}
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const clearSort = () => {
    onChange([]);
  };

  const finishDrag = () => {
    setDraggingIndex(null);
  };

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="sm" type="button" variant="outline">
            <ArrowDownUp className="size-3.5" />
            Sort
            {sortColumns.length > 0 ? (
              <Badge
                className="ml-0.5 h-4"
                presentation="count"
                variant="secondary"
              >
                {sortColumns.length}
              </Badge>
            ) : null}
          </Button>
        }
      />
      <DataGridPopoverContent
        align="end"
        aria-label="Sort rows"
        className="w-fit max-w-[min(calc(100vw-1rem),var(--available-width))] min-w-64 space-y-1.5 overflow-hidden p-2"
        collisionBoundary={popoverBoundary ?? undefined}
        style={popoverStyle}
      >
        <div className="flex items-center justify-between gap-4 px-1 text-xs">
          <span className="font-medium">Sort by</span>
          {sortColumns.length > 0 ? (
            <Button
              onClick={clearSort}
              presentation="muted"
              size="xs"
              type="button"
              variant="ghost"
            >
              Clear all
            </Button>
          ) : null}
        </div>

        {sortColumns.length === 0 ? (
          <p className="max-w-60 px-1 text-xs text-muted-foreground">
            No sort applied. Add a column or click a header in the grid.
          </p>
        ) : (
          <ul className="w-fit max-w-full space-y-1">
            {sortColumns.map((sort, index) => {
              const changeSort = (next: SortColumn) => {
                updateAt(index, next);
              };

              const startDrag = () => {
                setDraggingIndex(index);
              };

              const dropSort = (fromIndex: number) => {
                moveAt(fromIndex, index);
              };

              const removeSort = () => {
                removeAt(index);
              };

              return (
                <SortRow
                  columns={columns}
                  index={index}
                  isDragging={draggingIndex === index}
                  key={sort.columnKey}
                  onChange={changeSort}
                  onDragEnd={finishDrag}
                  onDragStart={startDrag}
                  onDrop={dropSort}
                  onRemove={removeSort}
                  sort={sort}
                  usedKeys={usedKeys}
                />
              );
            })}
          </ul>
        )}

        {canAddMore ? (
          addSortControl
        ) : (
          <Tooltip>
            <TooltipTrigger
              aria-label="Add sort column"
              render={<span className="block cursor-not-allowed" />}
            >
              {addSortControl}
            </TooltipTrigger>
            <TooltipContent>{addSortDisabledReason}</TooltipContent>
          </Tooltip>
        )}
        {canAddMore ? null : (
          <span className="sr-only" id={addSortDisabledReasonId}>
            {addSortDisabledReason}
          </span>
        )}
      </DataGridPopoverContent>
    </Popover>
  );
};

interface SortRowProps {
  columns: TableResultColumn[];
  index: number;
  isDragging: boolean;
  onChange: (next: SortColumn) => void;
  onDragEnd: () => void;
  onDragStart: () => void;
  onDrop: (fromIndex: number) => void;
  onRemove: () => void;
  sort: SortColumn;
  usedKeys: Set<string>;
}

const SortRow = ({
  columns,
  index,
  isDragging,
  onChange,
  onDragEnd,
  onDragStart,
  onDrop,
  onRemove,
  sort,
  usedKeys,
}: SortRowProps) => {
  const swapColumn = (next: string | null) => {
    if (!isNonEmptyString(next)) {
      return;
    }

    onChange({
      columnKey: next,
      direction: sort.direction,
    });
  };

  const swapDirection = (next: "ASC" | "DESC" | null) => {
    if (!next) {
      return;
    }

    onChange({
      columnKey: sort.columnKey,
      direction: next,
    });
  };

  const handleDragStart = (event: React.DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData(DRAG_DATA_KEY, String(index));

    event.dataTransfer.effectAllowed = "move";

    onDragStart();
  };

  const handleDrop = (event: React.DragEvent<HTMLButtonElement>) => {
    const raw = event.dataTransfer.getData(DRAG_DATA_KEY);

    if (!raw) {
      return;
    }

    event.preventDefault();

    const from = Number(raw);

    if (!Number.isSafeInteger(from) || from < 0 || String(from) !== raw) {
      return;
    }

    onDrop(from);
  };

  return (
    <li
      className={cn(
        "group/sort-row flex items-center gap-1 rounded-md transition-opacity",
        isDragging && "opacity-40"
      )}
    >
      <Button
        aria-label={`Drag sort column ${index + 1} to reorder`}
        className="cursor-grab active:cursor-grabbing"
        draggable={true}
        onDragEnd={onDragEnd}
        onDragOver={handleSortDragOver}
        onDragStart={handleDragStart}
        onDrop={handleDrop}
        size="icon-sm"
        title="Drag to reorder"
        type="button"
        variant="ghost"
      >
        <GripVertical
          aria-hidden={true}
          className="size-3.5 shrink-0 text-muted-foreground/60 group-hover/sort-row:text-foreground"
        />
      </Button>
      <Select onValueChange={swapColumn} value={sort.columnKey}>
        <SelectTrigger
          aria-label={`Sort column ${index + 1}`}
          className="w-[min(var(--sort-column-select-width),calc(100vw-12rem))] max-w-full"
          presentation="identifier"
          size="sm"
        >
          <SelectValue>{sort.columnKey}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {columns.map((column) => {
            if (
              column.columnName !== sort.columnKey &&
              usedKeys.has(column.columnName)
            ) {
              return null;
            }

            return (
              <SelectItem
                key={column.columnName}
                label={column.columnName}
                value={column.columnName}
              >
                <span className="flex w-full min-w-0">
                  <span
                    className="min-w-0 truncate font-mono text-xs"
                    title={column.columnName}
                  >
                    {column.columnName}
                  </span>
                </span>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      <Select onValueChange={swapDirection} value={sort.direction}>
        <SelectTrigger
          aria-label={`Sort direction ${index + 1}`}
          className="w-20"
          size="sm"
        >
          <SelectValue>{sort.direction}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem label="ASC" value="ASC">
            ASC
          </SelectItem>
          <SelectItem label="DESC" value="DESC">
            DESC
          </SelectItem>
        </SelectContent>
      </Select>
      <Button
        aria-label="Remove sort"
        className="shrink-0"
        onClick={onRemove}
        size="icon-sm"
        type="button"
        variant="ghost"
      >
        <X />
      </Button>
    </li>
  );
};

export { SortPopover };
