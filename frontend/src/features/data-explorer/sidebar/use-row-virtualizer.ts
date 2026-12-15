"use client";

import type { Rect, VirtualItem } from "@tanstack/virtual-core";
import {
  elementScroll,
  observeElementOffset,
  observeElementRect,
  Virtualizer,
} from "@tanstack/virtual-core";
import { useEffect, useLayoutEffect, useReducer } from "react";
import type { VirtualResourceListItem } from "./items";
import { assertNeverVirtualResourceListItem } from "./items";

const RESOURCE_LIST_FALLBACK_ITEM_SIZE = 32;

const RESOURCE_LIST_CATEGORY_ITEM_SIZE = 24;

const RESOURCE_LIST_RESOURCE_ITEM_SIZE = 26;

const RESOURCE_LIST_SENTINEL_ITEM_SIZE = 34;

const RESOURCE_LIST_SCHEMA_ITEM_SIZE = 28;

const RESOURCE_LIST_EMPTY_ITEM_SIZE = 24;

const RESOURCE_LIST_LOADING_ITEM_SIZE = 86;

const RESOURCE_LIST_INITIAL_RECT = { height: 420, width: 300 } satisfies Rect;

const useIsomorphicLayoutEffect =
  typeof document === "undefined" ? useEffect : useLayoutEffect;

const useResourceListVirtualizer = ({
  items,
  scrollElement,
}: {
  items: VirtualResourceListItem[];
  scrollElement: HTMLDivElement | null;
}) => {
  const [virtualizerState, rerender] = useReducer(
    (state: { virtualizer: Virtualizer<HTMLDivElement, Element> }) => ({
      ...state,
    }),
    null,
    () => ({
      virtualizer: new Virtualizer<HTMLDivElement, Element>({
        count: items.length,
        estimateSize: (index) => estimateResourceListItemSize(items[index]),
        getScrollElement: () => scrollElement,
        observeElementOffset,
        observeElementRect: observeResourceListRect,
        scrollToFn: elementScroll,
      }),
    })
  );

  const { virtualizer } = virtualizerState;

  virtualizer.setOptions({
    count: items.length,
    estimateSize: (index) => estimateResourceListItemSize(items[index]),
    getItemKey: (index) => getResourceListItemKey(items, index),
    getScrollElement: () => scrollElement,
    initialRect: RESOURCE_LIST_INITIAL_RECT,
    observeElementOffset,
    observeElementRect: observeResourceListRect,
    onChange: () => {
      rerender();
    },
    overscan: 8,
    scrollToFn: elementScroll,
  });

  const totalSize = items.reduce(
    (sum, item) => sum + estimateResourceListItemSize(item),
    0
  );

  useIsomorphicLayoutEffect(() => virtualizer._didMount(), [virtualizer]);

  useIsomorphicLayoutEffect(() => {
    virtualizer._willUpdate();
  });

  useIsomorphicLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, items.length, totalSize]);

  return {
    totalSize,
    virtualItems: readResourceVirtualItems(virtualizerState, items),
  } satisfies {
    totalSize: number;
    virtualItems: VirtualItem[];
  };
};

const readResourceVirtualItems = (
  state: { virtualizer: Virtualizer<HTMLDivElement, Element> },
  items: readonly VirtualResourceListItem[]
) =>
  state.virtualizer
    .getVirtualItems()
    .filter((item) => items[item.index] !== undefined);

const observeResourceListRect = (
  instance: Virtualizer<HTMLDivElement, Element>,
  onRectChange: (rect: Rect) => void
) => {
  let lastHeight: number | null = null;

  return observeElementRect(instance, (rect) => {
    const height =
      rect.height > 0 ? rect.height : RESOURCE_LIST_INITIAL_RECT.height;

    if (height === lastHeight) {
      return;
    }

    lastHeight = height;

    onRectChange({
      height,
      width: RESOURCE_LIST_INITIAL_RECT.width,
    });
  });
};

const estimateResourceListItemSize = (
  item: VirtualResourceListItem | undefined
) => {
  if (!item) {
    return RESOURCE_LIST_FALLBACK_ITEM_SIZE;
  }

  switch (item.kind) {
    case "category": {
      return RESOURCE_LIST_CATEGORY_ITEM_SIZE;
    }
    case "resource": {
      return RESOURCE_LIST_RESOURCE_ITEM_SIZE;
    }
    case "sentinel":
    case "schemas-sentinel": {
      return RESOURCE_LIST_SENTINEL_ITEM_SIZE;
    }
    case "schema": {
      return RESOURCE_LIST_SCHEMA_ITEM_SIZE;
    }
    case "loading": {
      return RESOURCE_LIST_LOADING_ITEM_SIZE;
    }
    case "empty": {
      return RESOURCE_LIST_EMPTY_ITEM_SIZE;
    }
    default: {
      return assertNeverVirtualResourceListItem(item);
    }
  }
};

const getResourceListItemKey = (
  items: VirtualResourceListItem[],
  index: number
) => {
  const item = items[index];

  if (!item) {
    throw new Error("Expected virtual resource list item");
  }

  return item.key;
};

export { useResourceListVirtualizer };
