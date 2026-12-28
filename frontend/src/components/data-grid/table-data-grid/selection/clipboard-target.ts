import type { ClipboardEvent } from "react";

const isNodeInside = (parent: Node, child: Node | null) =>
  child !== null && parent.contains(child);

const hasActiveTextSelectionInsideGrid = (
  event: ClipboardEvent<HTMLDivElement> | undefined
) => {
  if (!event) {
    return false;
  }

  const selection = globalThis.getSelection();

  if (
    !selection ||
    selection.isCollapsed ||
    selection.toString().length === 0
  ) {
    return false;
  }

  return (
    isNodeInside(event.currentTarget, selection.anchorNode) ||
    isNodeInside(event.currentTarget, selection.focusNode)
  );
};

export { hasActiveTextSelectionInsideGrid };
