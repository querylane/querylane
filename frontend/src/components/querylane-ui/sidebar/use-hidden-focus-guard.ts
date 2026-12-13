import { type RefObject, useEffect } from "react";

const SIDEBAR_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "[tabindex]",
  '[contenteditable="true"]',
].join(",");

function useHiddenSidebarFocusGuard({
  containerRef,
  hidden,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  hidden: boolean;
}) {
  useEffect(
    function syncHiddenSidebarFocusability() {
      const container = containerRef.current;

      if (!(container && hidden)) {
        return undefined;
      }

      const changedElements = [
        ...container.querySelectorAll<HTMLElement>(SIDEBAR_FOCUSABLE_SELECTOR),
      ].map((element) => ({
        element,
        tabIndex: element.getAttribute("tabindex"),
      }));

      for (const { element } of changedElements) {
        element.setAttribute("tabindex", "-1");
      }

      return (() => {
        for (const { element, tabIndex } of changedElements) {
          if (tabIndex === null) {
            element.removeAttribute("tabindex");
          } else {
            element.setAttribute("tabindex", tabIndex);
          }
        }
      }) satisfies (() => void) | undefined;
    },
    [containerRef, hidden]
  );
}

export { useHiddenSidebarFocusGuard };
