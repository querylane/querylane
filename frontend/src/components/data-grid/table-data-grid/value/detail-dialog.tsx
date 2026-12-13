import { Copy } from "lucide-react";
import type { ReactNode } from "react";
import { writeClipboard } from "@/components/data-grid/table-data-grid/cell/clipboard";
import { Button } from "@/components/querylane-ui/buttons/button";
import {
  Dialog,
  DialogContent,
} from "@/components/querylane-ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/querylane-ui/overlays/dialog/layout";

interface DataValueDialogProps {
  children: ReactNode;
  copyLabel: string;
  description: string;
  isTruncated: boolean;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  raw: string;
  title: string;
}

export function DataValueDialog({
  children,
  copyLabel,
  description,
  isTruncated,
  onOpenChange,
  open,
  raw,
  title,
}: DataValueDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="!flex max-h-[calc(100dvh-2rem)] w-[min(72rem,calc(100vw-2rem))] !max-w-[calc(100vw-2rem)] flex-col overflow-hidden"
        data-agent-hidden={true}
        presentation="spacious"
      >
        <DialogHeader className="shrink-0" presentation="closeable">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {isTruncated ? (
          <p className="rounded-md border border-warning-500/30 bg-warning-500/10 px-3 py-2 text-xs text-warning-700 dark:text-warning-300">
            This cell preview is truncated. Open the row detail drawer to load
            the full value.
          </p>
        ) : null}
        {children}
        <div className="flex shrink-0 justify-end">
          <Button
            onClick={() => {
              writeClipboard(raw);
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <Copy className="size-3.5" />
            {copyLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
