import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  EyeOff,
  Lock,
  LockOpen,
} from "lucide-react";
import type { MouseEvent, PointerEvent } from "react";
import { useId, useState } from "react";
import { Button } from "@/components/querylane-ui/buttons/button";
import { DropdownMenuCheckboxItem } from "@/components/querylane-ui/overlays/dropdown-menu/choices";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/querylane-ui/overlays/dropdown-menu/dropdown-menu";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/querylane-ui/overlays/dropdown-menu/items";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";

function stopHeaderClick(event: MouseEvent | PointerEvent) {
  event.stopPropagation();
}

interface ColumnHeaderMenuProps {
  canHide: boolean;
  columnName: string;
  columnRawType: string;
  isFrozen: boolean;
  onCopyName: () => void;
  /** Omit when the grid cannot hide columns; the item is then not shown. */
  onHide?: (() => void) | undefined;
  onSortAsc: () => void;
  onSortDesc: () => void;
  onToggleFreeze: () => void;
  sortDirection?: "ASC" | "DESC" | undefined;
}

function HideColumnItem({
  canHide,
  onHide,
}: {
  canHide: boolean;
  onHide: () => void;
}) {
  const hideDisabledReasonId = useId();

  return (
    <>
      <Tooltip disabled={canHide}>
        <TooltipTrigger
          render={
            <div
              className={canHide ? undefined : "cursor-not-allowed"}
              role="none"
            />
          }
        >
          <DropdownMenuItem
            aria-describedby={canHide ? undefined : hideDisabledReasonId}
            disabled={!canHide}
            onClick={onHide}
          >
            <EyeOff className="size-3.5" />
            Hide column
          </DropdownMenuItem>
        </TooltipTrigger>
        <TooltipContent side="right">
          At least one column must remain visible.
        </TooltipContent>
      </Tooltip>
      <span className="sr-only" id={hideDisabledReasonId}>
        At least one column must remain visible.
      </span>
    </>
  );
}

function ColumnHeaderMenu({
  canHide,
  columnName,
  columnRawType,
  isFrozen,
  onCopyName,
  onHide,
  onSortAsc,
  onSortDesc,
  onToggleFreeze,
  sortDirection,
}: ColumnHeaderMenuProps) {
  const [open, setOpen] = useState(false);

  function handleSortAsc() {
    onSortAsc();

    setOpen(false);
  }

  function handleSortDesc() {
    onSortDesc();

    setOpen(false);
  }

  return (
    <DropdownMenu onOpenChange={setOpen} open={open}>
      <DropdownMenuTrigger
        onClick={stopHeaderClick}
        onMouseDown={stopHeaderClick}
        onPointerDown={stopHeaderClick}
        render={
          <Button
            aria-label={`Open options for column ${columnName}`}
            className="shrink-0"
            presentation="muted"
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <ChevronDown />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col" presentation="stacked">
            <span className="truncate font-mono text-foreground">
              {columnName}
            </span>
            <span className="truncate font-mono text-xs">
              {columnRawType || "unknown type"}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={sortDirection === "ASC"}
          onCheckedChange={handleSortAsc}
        >
          <ArrowUp className="size-3.5" />
          Sort ascending
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={sortDirection === "DESC"}
          onCheckedChange={handleSortDesc}
        >
          <ArrowDown className="size-3.5" />
          Sort descending
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onCopyName}>
          <Copy className="size-3.5" />
          Copy name
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onToggleFreeze}>
          {isFrozen ? (
            <LockOpen className="size-3.5" />
          ) : (
            <Lock className="size-3.5" />
          )}
          {isFrozen ? "Unfreeze column" : "Freeze column"}
        </DropdownMenuItem>
        {onHide === undefined ? null : (
          <HideColumnItem canHide={canHide} onHide={onHide} />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { ColumnHeaderMenu };
