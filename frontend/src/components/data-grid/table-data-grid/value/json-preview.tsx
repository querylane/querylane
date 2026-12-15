import { Maximize2 } from "lucide-react";
import type { MouseEvent } from "react";
import {
  formatJsonPreview,
  formatPrettyJson,
  JSON_TITLE_MAX_LENGTH,
  truncateForAttribute,
} from "@/components/data-grid/table-data-grid/value/preview-format";
import { useDataValueDialogState } from "@/components/data-grid/table-data-grid/value/use-dialog-state";
import { Button } from "@/components/ui/querylane/buttons/button";
import { DataValuePreviewDialog } from "./preview-dialog";

interface JsonPreviewProps {
  columnName: string;
  isTruncated: boolean;
  raw: string;
  rawType: string;
}

const stopJsonMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
  event.stopPropagation();
};

const JsonPreview = ({
  columnName,
  isTruncated,
  raw,
  rawType,
}: JsonPreviewProps) => {
  const { mounted, onOpenChange, open, openDialog } = useDataValueDialogState();
  const preview = formatJsonPreview(raw);
  const pretty = open ? formatPrettyJson(raw) : "";
  const title = truncateForAttribute(raw, JSON_TITLE_MAX_LENGTH);

  const openJsonPreview = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    openDialog();
  };

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <code
        className="block min-w-0 flex-1 truncate font-mono text-xs whitespace-nowrap text-permission-600 dark:text-permission-400"
        data-testid={`${columnName}-json-preview`}
        title={title}
      >
        {preview}
      </code>
      <Button
        aria-label={`View full JSON for ${columnName}`}
        className="h-5 shrink-0"
        onClick={openJsonPreview}
        onMouseDown={stopJsonMouseDown}
        presentation="preview-toolbar"
        size="xs"
        type="button"
        variant="ghost"
      >
        <Maximize2 className="size-3" />
      </Button>
      {mounted ? (
        <DataValuePreviewDialog
          columnName={columnName}
          format="JSON"
          isTruncated={isTruncated}
          onOpenChange={onOpenChange}
          open={open}
          raw={raw}
          rawType={rawType}
        >
          {pretty}
        </DataValuePreviewDialog>
      ) : null}
    </span>
  );
};

export { JsonPreview };
