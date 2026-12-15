import type { RefObject } from "react";
import { useEffect } from "react";

const SIDEBAR_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "[tabindex]",
  '[contenteditable="true"]',
].join(",");

const disableSidebarTabStops = (container: HTMLDivElement) => {
  const changedElements = [
    ...container.querySelectorAll<HTMLElement>(SIDEBAR_FOCUSABLE_SELECTOR),
  ].map((element) => ({
    element,
    tabIndex: element.getAttribute("tabindex"),
  }));

  for (const { element } of changedElements) {
    element.setAttribute("tabindex", "-1");
  }

  return () => {
    for (const { element, tabIndex } of changedElements) {
      if (tabIndex === null) {
        element.removeAttribute("tabindex");
      } else {
        element.setAttribute("tabindex", tabIndex);
      }
    }
  };
};

const useHiddenSidebarFocusGuard = ({
  containerRef,
  hidden,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  hidden: boolean;
}) => {
  const syncHiddenSidebarFocusability =
    function syncHiddenSidebarFocusability() {
      const container = containerRef.current;

      return hidden && container !== null
        ? disableSidebarTabStops(container)
        : undefined;
    };

  useEffect(syncHiddenSidebarFocusability, [containerRef, hidden]);
};

export { useHiddenSidebarFocusGuard };
