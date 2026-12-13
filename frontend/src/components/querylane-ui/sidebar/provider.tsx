import { type ComponentProps, useState } from "react";
import {
  SidebarContext,
  type SidebarContextProps,
} from "@/components/querylane-ui/sidebar/context";
import { useIsMobile } from "@/components/querylane-ui/sidebar/use-mobile";
import { cn } from "@/lib/utils";

const SIDEBAR_WIDTH = "18rem";

const SIDEBAR_WIDTH_ICON = "3rem";

function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: ComponentProps<"div"> & {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = useState(false);
  const [hoverRevealOpen, setHoverRevealOpen] = useState(false);

  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = openProp ?? internalOpen;

  function setOpen(value: boolean | ((value: boolean) => boolean)) {
    const openState = typeof value === "function" ? value(open) : value;

    if (setOpenProp) {
      setOpenProp(openState);
    } else {
      setInternalOpen(openState);
    }
  }

  function toggleSidebar() {
    if (isMobile) {
      setOpenMobile((currentOpen) => !currentOpen);
    } else {
      setOpen((currentOpen) => !currentOpen);
    }
  }

  const state = open ? "expanded" : "collapsed";

  const contextValue: SidebarContextProps = {
    hoverRevealOpen,
    isMobile,
    open,
    openMobile,
    setHoverRevealOpen,
    setOpen,
    setOpenMobile,
    state,
    toggleSidebar,
  };

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        className={cn(
          "group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar",
          className
        )}
        data-querylane-slot="sidebar-wrapper"
        style={{
          "--sidebar-width": SIDEBAR_WIDTH,
          "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
          ...style,
        }}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export { SidebarProvider };
