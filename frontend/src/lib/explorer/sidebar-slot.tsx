"use client";

import { use, useState } from "react";
import { createPortal } from "react-dom";
import { ExplorerSidebarSlotContext } from "@/lib/explorer/sidebar-context";

const useSidebarSlot = () => {
  const [target, setTarget] = useState<HTMLElement | null>(null);

  return { setTarget, target };
};

/**
 * Bridges the shared sidebar rail and the lazily loaded Data Explorer: the
 * rail registers a slot element while the explorer page portals its object
 * browser into it. This keeps the explorer data layer (controller, queries)
 * inside the lazy explorer chunk while the rail owns the layout.
 */
const ExplorerSidebarSlotProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const slot = useSidebarSlot();

  return (
    <ExplorerSidebarSlotContext.Provider value={slot}>
      {children}
    </ExplorerSidebarSlotContext.Provider>
  );
};

/**
 * Renders children into the registered rail slot. Renders nothing while no
 * slot is mounted (sidebar suspense fallback, closed mobile sheet, or tests
 * without a provider) — explorer state lives in the controller and URL, so
 * unmounting the tree here loses nothing.
 */
const ExplorerSidebarPortal = ({ children }: { children: React.ReactNode }) => {
  const context = use(ExplorerSidebarSlotContext);

  if (!context?.target) {
    return null;
  }

  return createPortal(children, context.target);
};

export { ExplorerSidebarPortal, ExplorerSidebarSlotProvider };
