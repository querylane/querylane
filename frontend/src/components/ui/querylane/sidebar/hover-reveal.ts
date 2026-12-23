import type { RefObject } from "react";
import { useEffect } from "react";
import { useSidebar } from "./context";

const SIDEBAR_HOVER_REVEAL_TRIGGER_WIDTH = 20;

const SIDEBAR_HOVER_REVEAL_EDGE_BUFFER = 8;

const SIDEBAR_HOVER_REVEAL_CLOSE_DELAY = 80;

const SIDEBAR_HOVER_REVEAL_FALLBACK_WIDTH = 256;

const isHoverRevealPointer = (event: PointerEvent) =>
  event.pointerType === "mouse" || event.pointerType === "pen";

const isPointerWithinSidebarHoverRevealBounds = (
  container: HTMLDivElement | null,
  event: PointerEvent,
  side: "left" | "right"
) => {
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
};

const shouldKeepSidebarHoverRevealOpen = (container: HTMLDivElement | null) =>
  Boolean(container?.querySelector('[aria-haspopup][aria-expanded="true"]'));

interface SidebarHoverRevealOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  enabled: boolean;
  side: "left" | "right";
}

const listenForScreenEdge = (
  side: SidebarHoverRevealOptions["side"],
  setRevealed: (revealed: boolean) => void
) => {
  const openNearScreenEdge = (event: PointerEvent) => {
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
  };

  globalThis.window.addEventListener("pointermove", openNearScreenEdge, {
    passive: true,
  });

  return () => {
    globalThis.window.removeEventListener("pointermove", openNearScreenEdge);
  };
};

const listenForSidebarExit = (
  containerRef: SidebarHoverRevealOptions["containerRef"],
  side: SidebarHoverRevealOptions["side"],
  setRevealed: (revealed: boolean) => void
) => {
  let closeTimer: number | undefined;

  const clearCloseTimer = () => {
    if (closeTimer !== undefined) {
      globalThis.window.clearTimeout(closeTimer);

      closeTimer = undefined;
    }
  };

  const closeIfNoPopupOpen = () => {
    if (!shouldKeepSidebarHoverRevealOpen(containerRef.current)) {
      setRevealed(false);
    }
  };

  const scheduleRetraction = (event: PointerEvent) => {
    if (!isHoverRevealPointer(event)) {
      return;
    }

    const insideSidebar = isPointerWithinSidebarHoverRevealBounds(
      containerRef.current,
      event,
      side
    );

    const hasOpenPopup = shouldKeepSidebarHoverRevealOpen(containerRef.current);

    clearCloseTimer();

    if (!(insideSidebar || hasOpenPopup)) {
      closeTimer = globalThis.window.setTimeout(
        closeIfNoPopupOpen,
        SIDEBAR_HOVER_REVEAL_CLOSE_DELAY
      );
    }
  };

  globalThis.window.addEventListener("pointermove", scheduleRetraction, {
    passive: true,
  });

  globalThis.window.addEventListener("blur", closeIfNoPopupOpen);

  return () => {
    clearCloseTimer();

    globalThis.window.removeEventListener("pointermove", scheduleRetraction);

    globalThis.window.removeEventListener("blur", closeIfNoPopupOpen);
  };
};

const useSidebarHoverReveal = ({
  containerRef,
  enabled,
  side,
}: SidebarHoverRevealOptions) => {
  const { hoverRevealOpen: revealed, setHoverRevealOpen: setRevealed } =
    useSidebar();

  const releaseHoverReveal = function releaseHoverReveal() {
    return enabled
      ? () => {
          setRevealed(false);
        }
      : undefined;
  };

  useEffect(releaseHoverReveal, [enabled, setRevealed]);

  const watchSidebarHover = function watchSidebarHover() {
    const subscribe = revealed
      ? () => listenForSidebarExit(containerRef, side, setRevealed)
      : () => listenForScreenEdge(side, setRevealed);

    return enabled ? subscribe() : undefined;
  };

  useEffect(watchSidebarHover, [
    containerRef,
    enabled,
    revealed,
    setRevealed,
    side,
  ]);

  return enabled && revealed;
};

export { useSidebarHoverReveal };
