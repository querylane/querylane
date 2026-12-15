import { Maximize2 } from "lucide-react";
import type { MouseEvent } from "react";
import { truncateForAttribute } from "@/components/data-grid/table-data-grid/value/preview-format";
import { useDataValueDialogState } from "@/components/data-grid/table-data-grid/value/use-dialog-state";
import { Button } from "@/components/ui/querylane/buttons/button";
import { DataValuePreviewDialog } from "./preview-dialog";

const TEXT_TITLE_MAX_LENGTH = 1000;
const TEXT_PREVIEW_MAX_LENGTH = 4000;

interface TextPreviewProps {
  columnName: string;
  isTruncated: boolean;
  raw: string;
  rawType: string;
}

const stopTextMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
  event.stopPropagation();
};

const TextPreview = ({
  columnName,
  isTruncated,
  raw,
  rawType,
}: TextPreviewProps) => {
  const { mounted, onOpenChange, open, openDialog } = useDataValueDialogState();

  const preview = truncateForAttribute(
    raw.replaceAll(/\s+/gu, " "),
    TEXT_PREVIEW_MAX_LENGTH
  );

  const title = truncateForAttribute(raw, TEXT_TITLE_MAX_LENGTH);

  const openTextPreview = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();

    openDialog();
  };

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span
        className="block min-w-0 flex-1 truncate whitespace-nowrap"
        data-testid={`${columnName}-text-preview`}
        title={title}
      >
        {preview}
      </span>
      <Button
        aria-label={`View full text for ${columnName}`}
        className="h-5 shrink-0"
        onClick={openTextPreview}
        onMouseDown={stopTextMouseDown}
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
          format="text"
          isTruncated={isTruncated}
          onOpenChange={onOpenChange}
          open={open}
          raw={raw}
          rawType={rawType}
        >
          {raw}
        </DataValuePreviewDialog>
      ) : null}
    </span>
  );
};

export { TextPreview };
