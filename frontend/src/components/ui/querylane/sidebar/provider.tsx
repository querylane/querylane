import { cn } from "cn";
import type { ComponentProps } from "react";
import { useState } from "react";
import type { SidebarContextProps } from "@/components/ui/querylane/sidebar/context";
import { SidebarContext } from "@/components/ui/querylane/sidebar/context";
import { useIsMobile } from "@/components/ui/querylane/sidebar/use-mobile";

const SIDEBAR_WIDTH = "18rem";

const SIDEBAR_WIDTH_ICON = "3rem";

const useSidebarProviderValue = ({
  defaultOpen,
  openProp,
  setOpenProp,
}: {
  defaultOpen: boolean;
  openProp: boolean | undefined;
  setOpenProp: ((open: boolean) => void) | undefined;
}) => {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = useState(false);
  const [hoverRevealOpen, setHoverRevealOpen] = useState(false);

  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = openProp ?? internalOpen;

  const setOpen = (value: boolean | ((value: boolean) => boolean)) => {
    const openState = typeof value === "function" ? value(open) : value;

    if (setOpenProp) {
      setOpenProp(openState);
    } else {
      setInternalOpen(openState);
    }
  };

  const toggleSidebar = () => {
    if (isMobile) {
      setOpenMobile((currentOpen) => !currentOpen);
    } else {
      setOpen((currentOpen) => !currentOpen);
    }
  };

  const state = open ? "expanded" : "collapsed";

  const contextValue: SidebarContextProps = {
    hoverRevealOpen: !(open || isMobile) && hoverRevealOpen,
    isMobile,
    open,
    openMobile,
    setHoverRevealOpen,
    setOpen,
    setOpenMobile,
    state,
    toggleSidebar,
  };

  return contextValue;
};

const SidebarProvider = ({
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
}) => {
  const contextValue = useSidebarProviderValue({
    defaultOpen,
    openProp,
    setOpenProp,
  });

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
};

export { SidebarProvider };
