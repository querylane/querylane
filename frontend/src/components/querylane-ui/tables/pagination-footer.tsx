import { ChevronLeft, ChevronRight } from "lucide-react";
import { SelectValue } from "@/components/form-controls/select-extensions";
import { Button } from "@/components/ui/buttons/button";
import { SelectItem } from "@/components/ui/forms/select/options";
import { SelectContent } from "@/components/ui/forms/select/popup";
import { Select, SelectTrigger } from "@/components/ui/forms/select/select";
import { PAGE_SIZE_OPTIONS, pageSizeFromValue } from "@/lib/pagination";
import { cn } from "@/lib/utils";

interface PaginationFooterProps {
  className?: string | undefined;
  hasNext: boolean;
  hasPrev: boolean;
  onNext: () => void;
  onPageSizeChange: (next: number) => void;
  onPrev: () => void;
  pageLabel: string;
  pageSize: number;
  pageSizeLabel?: string;
  pageSizeOptions?: readonly number[];
  presentation?: "inset" | undefined;
}

export function PaginationFooter({
  className,
  hasNext,
  hasPrev,
  onNext,
  onPageSizeChange,
  onPrev,
  pageLabel,
  pageSize,
  pageSizeLabel = "Rows per page",
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  presentation,
}: PaginationFooterProps) {
  return (
    <div
      className={cn(
        "flex min-h-8 flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs text-muted-foreground",
        presentation === "inset" && "px-3 py-2 sm:px-4",
        className
      )}
      data-querylane-slot="pagination-footer"
    >
      <div className="flex items-center gap-2">
        <span className="text-(length:--text-label-sm)">{pageSizeLabel}</span>
        <Select
          onValueChange={(value) => {
            const nextPageSize = pageSizeFromValue(value, pageSizeOptions);

            if (nextPageSize !== undefined) {
              onPageSizeChange(nextPageSize);
            }
          }}
          value={String(pageSize)}
        >
          <SelectTrigger aria-label={pageSizeLabel} size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((size) => (
              <SelectItem key={size} label={String(size)} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-1">
        <Button
          aria-label="Previous page"
          disabled={!hasPrev}
          onClick={onPrev}
          size="icon-sm"
          type="button"
          variant="outline"
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        <span className="px-1 font-mono tabular-nums">{pageLabel}</span>
        <Button
          aria-label="Next page"
          disabled={!hasNext}
          onClick={onNext}
          size="icon-sm"
          type="button"
          variant="outline"
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
