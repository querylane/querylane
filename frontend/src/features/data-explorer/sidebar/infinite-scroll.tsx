"use client";

import { useEffect, useRef } from "react";

function CategoryInfiniteScrollSentinel({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  scrollRoot,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  scrollRoot?: Element | null;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(
    function loadMoreWhenVisible() {
      const element = ref.current;

      if (!(element && hasNextPage) || isFetchingNextPage) {
        return undefined;
      }

      if (scrollRoot === null) {
        return undefined;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            onLoadMore();
          }
        },
        { root: scrollRoot ?? null }
      );

      observer.observe(element);

      return (() => {
        observer.disconnect();
      }) satisfies (() => void) | undefined;
    },
    [hasNextPage, isFetchingNextPage, onLoadMore, scrollRoot]
  );

  if (!(hasNextPage || isFetchingNextPage)) {
    return null;
  }

  return (
    <div
      className="flex h-[34px] items-center px-3 text-xs text-muted-foreground"
      ref={ref}
    >
      {isFetchingNextPage ? "Loading more…" : "Scroll for more"}
    </div>
  );
}

export { CategoryInfiniteScrollSentinel };
