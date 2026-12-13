"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  type QueryPageSize,
  queryPageSizeFromValue,
  queryPaginationRange,
} from "@/components/console-pages/database/query-insights/pagination-model";
import { SelectValue } from "@/components/form-controls/select-extensions";
import { Button } from "@/components/querylane-ui/buttons/button";
import { SelectItem } from "@/components/ui/forms/select/options";
import { SelectContent } from "@/components/ui/forms/select/popup";
import { Select, SelectTrigger } from "@/components/ui/forms/select/select";
import { PAGE_SIZE_OPTIONS } from "@/lib/pagination";
import { isNonEmptyString } from "@/lib/value-guards";

function QueryPaginationFooter({
  onNextPage,
  onPageSizeChange,
  onPreviousPage,
  pageCount,
  pageIndex,
  pageSize,
  totalRows,
}: {
  onNextPage: () => void;
  onPageSizeChange: (pageSize: QueryPageSize) => void;
  onPreviousPage: () => void;
  pageCount: number;
  pageIndex: number;
  pageSize: QueryPageSize;
  totalRows: number;
}) {
  const { end, start } = queryPaginationRange({
    pageIndex,
    pageSize,
    totalRows,
  });

  return (
    <div
      className="flex min-h-10 flex-wrap items-center gap-2 border-t px-5 py-2 text-xs text-muted-foreground"
      data-querylane-slot="query-insights-pagination"
    >
      {totalRows > 0 ? (
        <span className="tabular-nums">
          Showing {start}–{end} of {totalRows}
        </span>
      ) : null}
      <span className="ml-2 text-xs">Rows per page</span>
      <Select
        onValueChange={(value) => {
          if (!isNonEmptyString(value)) {
            return;
          }

          const nextPageSize = queryPageSizeFromValue(value);

          if (nextPageSize !== null) {
            onPageSizeChange(nextPageSize);
          }
        }}
        value={String(pageSize)}
      >
        <SelectTrigger aria-label="Rows per page" className="h-7" size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAGE_SIZE_OPTIONS.map((size) => (
            <SelectItem key={size} label={String(size)} value={String(size)}>
              {size}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="ml-auto flex items-center gap-1">
        <Button
          aria-label="Previous page"
          className="size-7"
          disabled={pageIndex <= 0}
          onClick={onPreviousPage}
          presentation="unpadded"
          size="sm"
          type="button"
          variant="outline"
        >
          <ChevronLeft className="size-3" />
        </Button>
        <span className="px-1 font-mono tabular-nums">
          Page {pageIndex + 1} of {pageCount}
        </span>
        <Button
          aria-label="Next page"
          className="size-7"
          disabled={pageIndex >= pageCount - 1}
          onClick={onNextPage}
          presentation="unpadded"
          size="sm"
          type="button"
          variant="outline"
        >
          <ChevronRight className="size-3" />
        </Button>
      </div>
    </div>
  );
}

export { QueryPaginationFooter };
