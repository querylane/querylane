import { cn } from "cn";
import type { ComponentProps } from "react";
import { useEffect, useId, useRef } from "react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/querylane/overlays/drawer";
import { useSidebar } from "@/components/ui/querylane/sidebar/context";
import { SidebarTrigger } from "./controls";
import { useSidebarHoverReveal } from "./hover-reveal";
import styles from "./sidebar.module.css";
import { useHiddenSidebarFocusGuard } from "./use-hidden-focus-guard";

const { gap: gapClass, panel: panelClass } = styles;

const SIDEBAR_WIDTH_MOBILE = "18rem";

const SidebarOffcanvasTrigger = ({
  show,
  side,
  sidebarContainerId,
}: {
  show: boolean;
  side: "left" | "right";
  sidebarContainerId: string;
}) => {
  if (!show) {
    return null;
  }

  return (
    <SidebarTrigger
      aria-controls={sidebarContainerId}
      aria-expanded={false}
      aria-label="Expand menu"
      className={cn(
        "fixed top-1/2 z-20 hidden h-12 w-6 -translate-y-1/2 rounded-none border-sidebar-border bg-sidebar text-sidebar-foreground shadow-sm hover:bg-sidebar-accent focus-visible:ring-2 lg:inline-flex",
        side === "left"
          ? "left-0 rounded-r-md border-y border-r"
          : "right-0 rounded-l-md border-y border-l"
      )}
    />
  );
};

const shouldRevealSidebarOnHover = (
  collapsible: "offcanvas" | "icon" | "none",
  state: "expanded" | "collapsed",
  isMobile: boolean
) => collapsible === "offcanvas" && state === "collapsed" && !isMobile;

const isSidebarOffcanvasHidden = (
  collapsible: "offcanvas" | "icon" | "none",
  state: "expanded" | "collapsed",
  hoverRevealOpen: boolean
) => collapsible === "offcanvas" && state === "collapsed" && !hoverRevealOpen;

const hasFloatingSidebarLayout = (variant: "sidebar" | "floating" | "inset") =>
  variant === "floating" || variant === "inset";

const Sidebar = ({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  className,
  children,
  dir,
  ...props
}: ComponentProps<"div"> & {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  collapsible?: "offcanvas" | "icon" | "none";
}) => {
  const { isMobile, state, openMobile, setHoverRevealOpen, setOpenMobile } =
    useSidebar();

  const hoverRevealContainerRef = useRef<HTMLDivElement>(null);
  const generatedSidebarId = useId();

  const hoverRevealOpen = useSidebarHoverReveal({
    containerRef: hoverRevealContainerRef,
    enabled: shouldRevealSidebarOnHover(collapsible, state, isMobile),
    side,
  });

  const isHiddenOffcanvas = isSidebarOffcanvasHidden(
    collapsible,
    state,
    hoverRevealOpen
  );

  const sidebarContainerId = props.id ?? generatedSidebarId;

  useHiddenSidebarFocusGuard({
    containerRef: hoverRevealContainerRef,
    hidden: isHiddenOffcanvas,
  });

  const syncHoverRevealContext = function syncHoverRevealContext() {
    setHoverRevealOpen(hoverRevealOpen);

    return () => {
      setHoverRevealOpen(false);
    };
  };

  useEffect(syncHoverRevealContext, [hoverRevealOpen, setHoverRevealOpen]);

  if (collapsible === "none") {
    return (
      <div
        className={cn(
          "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground",
          className
        )}
        data-querylane-slot="sidebar"
        {...props}
      >
        {children}
      </div>
    );
  }

  if (isMobile) {
    return (
      <Drawer
        onOpenChange={setOpenMobile}
        open={openMobile}
        swipeDirection={side}
      >
        <DrawerContent
          className="w-[min(var(--sidebar-width),calc(100vw-1rem))] bg-sidebar p-0 text-sidebar-foreground sm:max-w-none"
          data-mobile="true"
          data-querylane-slot="sidebar"
          data-sidebar="sidebar"
          dir={dir}
          {...props}
          style={{
            "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
          }}
        >
          <div className="sr-only">
            <DrawerTitle>Sidebar</DrawerTitle>
            <DrawerDescription>Displays the mobile sidebar.</DrawerDescription>
          </div>
          <div className="flex size-full flex-col">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <div
      className="group peer hidden text-sidebar-foreground lg:block"
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-querylane-slot="sidebar"
      data-side={side}
      data-state={state}
      data-variant={variant}
    >
      <div
        className={cn(
          "relative w-(--sidebar-width) bg-transparent duration-200 ease-linear",
          gapClass,
          "group-data-[collapsible=offcanvas]:w-0",
          "group-data-[side=right]:rotate-180",
          hasFloatingSidebarLayout(variant)
            ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)"
        )}
        data-querylane-slot="sidebar-gap"
      />
      <div
        aria-hidden={isHiddenOffcanvas ? true : undefined}
        className={cn(
          "fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) duration-200 ease-linear group-data-[collapsible=offcanvas]:pointer-events-none group-data-[collapsible=offcanvas]:data-[hover-reveal=open]:pointer-events-auto group-data-[collapsible=offcanvas]:data-[hover-reveal=open]:z-30 group-data-[collapsible=offcanvas]:data-[hover-reveal=open]:shadow-2xl data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:-translate-x-full data-[side=left]:group-data-[collapsible=offcanvas]:data-[hover-reveal=open]:translate-x-0 data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:translate-x-full data-[side=right]:group-data-[collapsible=offcanvas]:data-[hover-reveal=open]:translate-x-0 lg:flex",
          panelClass,
          hasFloatingSidebarLayout(variant)
            ? "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l",
          className
        )}
        data-hover-reveal={hoverRevealOpen ? "open" : "closed"}
        data-querylane-slot="sidebar-container"
        data-side={side}
        id={sidebarContainerId}
        inert={isHiddenOffcanvas ? true : undefined}
        ref={hoverRevealContainerRef}
        {...props}
      >
        <div
          className="flex size-full flex-col bg-sidebar group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 group-data-[variant=floating]:ring-sidebar-border"
          data-querylane-slot="sidebar-inner"
          data-sidebar="sidebar"
        >
          {children}
        </div>
      </div>
      <SidebarOffcanvasTrigger
        show={state === "collapsed" && collapsible === "offcanvas"}
        side={side}
        sidebarContainerId={sidebarContainerId}
      />
    </div>
  );
};

export { Sidebar };
