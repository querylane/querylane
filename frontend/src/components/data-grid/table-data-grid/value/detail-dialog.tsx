import { Copy } from "lucide-react";
import type { ReactNode } from "react";
import { writeClipboard } from "@/components/data-grid/table-data-grid/cell/clipboard";
import { Button } from "@/components/ui/querylane/buttons/button";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/querylane/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/querylane/overlays/dialog/layout";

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

export const DataValueDialog = ({
  children,
  copyLabel,
  description,
  isTruncated,
  onOpenChange,
  open,
  raw,
  title,
}: DataValueDialogProps) => {
  const actionLabel = isTruncated ? "Copy preview" : copyLabel;

  const copyRawValue = () => {
    writeClipboard(raw);
  };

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
            This preview is truncated. Check row details to see whether the full
            value is available.
          </p>
        ) : null}
        {children}
        <div className="flex shrink-0 justify-end">
          <Button
            onClick={copyRawValue}
            size="sm"
            type="button"
            variant="outline"
          >
            <Copy className="size-3.5" />
            {actionLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
