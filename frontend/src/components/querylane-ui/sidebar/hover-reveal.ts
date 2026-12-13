import { type RefObject, useEffect, useRef, useState } from "react";

const SIDEBAR_HOVER_REVEAL_TRIGGER_WIDTH = 20;

const SIDEBAR_HOVER_REVEAL_EDGE_BUFFER = 8;

const SIDEBAR_HOVER_REVEAL_CLOSE_DELAY = 80;

const SIDEBAR_HOVER_REVEAL_FALLBACK_WIDTH = 256;

function isHoverRevealPointer(event: PointerEvent) {
  return event.pointerType === "mouse" || event.pointerType === "pen";
}

function isPointerWithinSidebarHoverRevealBounds(
  container: HTMLDivElement | null,
  event: PointerEvent,
  side: "left" | "right"
) {
  const rect = container?.getBoundingClientRect();

  if (!rect) {
    const sidebarWidth = SIDEBAR_HOVER_REVEAL_FALLBACK_WIDTH;

    return side === "left"
      ? event.clientX <= sidebarWidth + SIDEBAR_HOVER_REVEAL_EDGE_BUFFER
      : event.clientX >=
          globalThis.window.innerWidth -
            sidebarWidth -
            SIDEBAR_HOVER_REVEAL_EDGE_BUFFER;
  }

  const verticalInside =
    event.clientY >= rect.top - SIDEBAR_HOVER_REVEAL_EDGE_BUFFER &&
    event.clientY <= rect.bottom + SIDEBAR_HOVER_REVEAL_EDGE_BUFFER;

  if (!verticalInside) {
    return false;
  }

  return side === "left"
    ? event.clientX <= rect.right + SIDEBAR_HOVER_REVEAL_EDGE_BUFFER
    : event.clientX >= rect.left - SIDEBAR_HOVER_REVEAL_EDGE_BUFFER;
}

function shouldKeepSidebarHoverRevealOpen(container: HTMLDivElement | null) {
  return Boolean(
    container?.querySelector('[aria-haspopup][aria-expanded="true"]')
  );
}

function useSidebarHoverReveal({
  containerRef,
  enabled,
  side,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  enabled: boolean;
  side: "left" | "right";
}) {
  const [revealed, setRevealed] = useState(false);
  const [previousEnabled, setPreviousEnabled] = useState(enabled);
  const closeTimerRef = useRef<number | undefined>(undefined);

  if (previousEnabled !== enabled) {
    setPreviousEnabled(enabled);

    if (!enabled) {
      setRevealed(false);
    }
  }

  useEffect(
    function revealSidebarFromScreenEdge() {
      if (!(enabled && !revealed)) {
        return undefined;
      }

      function handlePointerMove(event: PointerEvent) {
        if (!isHoverRevealPointer(event)) {
          return;
        }

        const nearEdge =
          side === "left"
            ? event.clientX <= SIDEBAR_HOVER_REVEAL_TRIGGER_WIDTH
            : event.clientX >=
              globalThis.window.innerWidth - SIDEBAR_HOVER_REVEAL_TRIGGER_WIDTH;

        if (nearEdge) {
          setRevealed(true);
        }
      }

      globalThis.window.addEventListener("pointermove", handlePointerMove, {
        passive: true,
      });

      return (() => {
        globalThis.window.removeEventListener("pointermove", handlePointerMove);
      }) satisfies (() => void) | undefined;
    },
    [enabled, revealed, side]
  );

  useEffect(
    function retractSidebarAwayFromPointer() {
      if (!(enabled && revealed)) {
        return undefined;
      }

      function clearCloseTimer() {
        if (closeTimerRef.current !== undefined) {
          globalThis.window.clearTimeout(closeTimerRef.current);

          closeTimerRef.current = undefined;
        }
      }

      function handlePointerMove(event: PointerEvent) {
        if (!isHoverRevealPointer(event)) {
          return;
        }

        const insideSidebar = isPointerWithinSidebarHoverRevealBounds(
          containerRef.current,
          event,
          side
        );

        if (
          insideSidebar ||
          shouldKeepSidebarHoverRevealOpen(containerRef.current)
        ) {
          clearCloseTimer();

          return;
        }

        clearCloseTimer();

        closeTimerRef.current = globalThis.window.setTimeout(
          function closeSidebarHoverReveal() {
            if (shouldKeepSidebarHoverRevealOpen(containerRef.current)) {
              return;
            }

            setRevealed(false);
          },
          SIDEBAR_HOVER_REVEAL_CLOSE_DELAY
        );
      }

      function handleWindowBlur() {
        if (shouldKeepSidebarHoverRevealOpen(containerRef.current)) {
          return;
        }

        setRevealed(false);
      }

      globalThis.window.addEventListener("pointermove", handlePointerMove, {
        passive: true,
      });

      globalThis.window.addEventListener("blur", handleWindowBlur);

      return (() => {
        clearCloseTimer();

        globalThis.window.removeEventListener("pointermove", handlePointerMove);

        globalThis.window.removeEventListener("blur", handleWindowBlur);
      }) satisfies (() => void) | undefined;
    },
    [containerRef, enabled, revealed, side]
  );

  return revealed;
}

export { useSidebarHoverReveal };
