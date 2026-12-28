import { Copy, FileCodeCorner, Rows3 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
} from "@/components/ui/querylane/overlays/dropdown-menu/dropdown-menu";
import { DropdownMenuItem } from "@/components/ui/querylane/overlays/dropdown-menu/items";

interface CellContextMenuProps {
  left: number;
  onClose: () => void;
  onCopyCell: () => void;
  onCopyRow: () => void;
  onCopyRowAsSql?: (() => void) | undefined;
  returnFocusTo: HTMLElement;
  top: number;
}

const CellContextMenu = ({
  left,
  onClose,
  onCopyCell,
  onCopyRow,
  onCopyRowAsSql,
  returnFocusTo,
  top,
}: CellContextMenuProps) => {
  const anchor = {
    getBoundingClientRect: () => ({
      bottom: top,
      height: 0,
      left,
      right: left,
      top,
      width: 0,
      x: left,
      y: top,
    }),
  };

  const handleMenuOpenChange = (open: boolean) => {
    if (!open) {
      onClose();
    }
  };

  const restoreMenuFocus = () => returnFocusTo;

  return (
    <DropdownMenu modal={false} onOpenChange={handleMenuOpenChange} open={true}>
      <DropdownMenuContent
        align="start"
        anchor={anchor}
        aria-label="Cell actions"
        className="w-auto min-w-40"
        data-agent-hidden={true}
        finalFocus={restoreMenuFocus}
        sideOffset={0}
      >
        <DropdownMenuItem onClick={onCopyCell} presentation="compact">
          <Copy className="size-3.5" />
          Copy cell
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyRow} presentation="compact">
          <Rows3 className="size-3.5" />
          Copy row
        </DropdownMenuItem>
        {onCopyRowAsSql ? (
          <DropdownMenuItem onClick={onCopyRowAsSql} presentation="compact">
            <FileCodeCorner className="size-3.5" />
            Copy row as INSERT
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export { CellContextMenu };
