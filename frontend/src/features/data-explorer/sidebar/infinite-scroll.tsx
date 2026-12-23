"use client";

import { useEffect, useRef } from "react";

const observeSentinel = (
  element: HTMLElement,
  root: Element | null,
  onLoadMore: () => void
) => {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onLoadMore();
      }
    },
    { root }
  );

  observer.observe(element);

  return () => {
    observer.disconnect();
  };
};

const CategoryInfiniteScrollSentinel = ({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  scrollRoot,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  scrollRoot?: Element | null;
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const loadMoreWhenVisible = function loadMoreWhenVisible() {
    const element = ref.current;

    return element && hasNextPage && !isFetchingNextPage && scrollRoot !== null
      ? observeSentinel(element, scrollRoot ?? null, onLoadMore)
      : undefined;
  };

  useEffect(loadMoreWhenVisible, [
    hasNextPage,
    isFetchingNextPage,
    onLoadMore,
    scrollRoot,
  ]);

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
};

export { CategoryInfiniteScrollSentinel };
