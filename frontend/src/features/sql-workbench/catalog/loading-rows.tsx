"use client";

import { Skeleton } from "@/components/querylane-ui/feedback/skeleton";

function LoadingRows({
  rows,
}: {
  rows: readonly {
    id: string;
    width: string;
  }[];
}) {
  return (
    <div aria-busy="true" className="space-y-1.5 px-2 py-1">
      {rows.map((row) => (
        <div className="flex items-center gap-2" key={row.id}>
          <Skeleton className="size-3.5 shrink-0" presentation="glyph" />
          <Skeleton
            className="h-3 w-(--skeleton-width)"
            style={{ "--skeleton-width": row.width }}
          />
        </div>
      ))}
    </div>
  );
}

export { LoadingRows };
