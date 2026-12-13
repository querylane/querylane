import type { ClipboardEvent } from "react";

function isNodeInside(parent: Node, child: Node | null) {
  return child !== null && parent.contains(child);
}

function hasActiveTextSelectionInsideGrid(
  event: ClipboardEvent<HTMLDivElement> | undefined
) {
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
}

export { hasActiveTextSelectionInsideGrid };
