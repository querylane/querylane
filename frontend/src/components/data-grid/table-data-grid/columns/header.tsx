import { ArrowDown, ArrowUp, KeyRound, Lock } from "lucide-react";
import { ColumnHeaderMenu } from "@/components/data-grid/table-data-grid/columns/header-menu";
import { cn } from "@/lib/utils";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

type SortDirection = "ASC" | "DESC";

interface ColumnHeaderProps {
  canHide: boolean;
  column: TableResultColumn;
  isFrozen: boolean;
  isPrimaryKey: boolean;
  onCopyName: () => void;
  onHide?: (() => void) | undefined;
  onSortAsc: () => void;
  onSortDesc: () => void;
  onToggleFreeze: () => void;
  /** Hides the sort/hide/freeze menu (read-only result views). */
  showMenu?: boolean | undefined;
  sortDirection?: SortDirection | undefined;
  sortPriority?: number | undefined;
}

function ColumnHeader({
  canHide,
  showMenu = true,
  column,
  isFrozen,
  isPrimaryKey,
  onCopyName,
  onHide,
  onSortAsc,
  onSortDesc,
  onToggleFreeze,
  sortDirection,
  sortPriority,
}: ColumnHeaderProps) {
  return (
    <div className="flex size-full min-w-0 items-center gap-1.5 overflow-hidden">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
        {isFrozen ? (
          <Lock
            aria-label="Frozen column"
            className="size-3 shrink-0 text-reference-500 dark:text-reference-400"
          />
        ) : null}
        {isPrimaryKey ? (
          <KeyRound
            aria-label="Primary key"
            className="size-3 shrink-0 text-warning-500"
          />
        ) : null}
        <span
          className={cn(
            "min-w-[2ch] truncate text-xs font-medium text-foreground",
            column.isNullable ? "" : "font-semibold"
          )}
        >
          {column.columnName}
        </span>
        <span className="min-w-0 truncate font-mono tracking-wide text-(length:--text-micro) text-muted-foreground uppercase">
          {column.rawType}
        </span>
        {sortDirection ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-foreground/70">
            {sortDirection === "ASC" ? (
              <ArrowUp aria-label="Sorted ascending" className="size-3" />
            ) : (
              <ArrowDown aria-label="Sorted descending" className="size-3" />
            )}
            {typeof sortPriority === "number" &&
            sortPriority !== 0 &&
            !Number.isNaN(sortPriority) ? (
              <span className="font-mono text-xs tabular-nums">
                {sortPriority}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      {showMenu ? (
        <span className="ml-auto shrink-0">
          <ColumnHeaderMenu
            canHide={canHide}
            columnName={column.columnName}
            columnRawType={column.rawType}
            isFrozen={isFrozen}
            onCopyName={onCopyName}
            onHide={onHide}
            onSortAsc={onSortAsc}
            onSortDesc={onSortDesc}
            onToggleFreeze={onToggleFreeze}
            sortDirection={sortDirection}
          />
        </span>
      ) : null}
    </div>
  );
}

export { ColumnHeader };
