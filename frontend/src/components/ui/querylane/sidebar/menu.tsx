import { Button as SidebarButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";
import { Skeleton } from "@/components/ui/feedback/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { useSidebar } from "@/components/ui/querylane/sidebar/context";
import { BaseUiAgent } from "@/features/ui-agent/base/adapter";
import { useMountResource } from "@/hooks/use-mount-resource";
import styles from "./sidebar.module.css";

const { menuButton: menuButtonClass } = styles;

const SKELETON_MIN_WIDTH_PERCENT = 50;

const SKELETON_WIDTH_RANGE_PERCENT = 40;

const SidebarMenu = ({ className, ...props }: ComponentProps<"ul">) => (
  <ul
    className={cn("flex w-full min-w-0 flex-col gap-1", className)}
    data-querylane-slot="sidebar-menu"
    data-sidebar="menu"
    {...props}
  />
);

const SidebarMenuItem = ({ className, ...props }: ComponentProps<"li">) => (
  <li
    className={cn("group/menu-item relative", className)}
    data-querylane-slot="sidebar-menu-item"
    data-sidebar="menu-item"
    {...props}
  />
);

const sidebarMenuButtonVariants = cva(
  cn(
    "peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm ring-sidebar-ring outline-hidden group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate",
    menuButtonClass
  ),
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-8 text-sm",
        lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!",
        sm: "h-7 text-xs",
      },
      variant: {
        subtle: "text-sidebar-foreground/70 hover:text-sidebar-foreground",
        default: "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        outline:
          "bg-background shadow-(--shadow-sidebar-border) hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:shadow-(--shadow-sidebar-accent)",
      },
    },
  }
);

const SidebarMenuButton = ({
  render,
  isActive = false,
  variant = "default",
  size = "default",
  tooltip,
  className,
  ...props
}: ComponentProps<typeof SidebarButtonPrimitive> & {
  isActive?: boolean;
  tooltip?: string | ComponentProps<typeof TooltipContent>;
} & VariantProps<typeof sidebarMenuButtonVariants>) => {
  const { hoverRevealOpen, isMobile, state } = useSidebar();

  const renderButton = (triggerProps: ComponentProps<"button"> = {}) => (
    <BaseUiAgent kind="button">
      <SidebarButtonPrimitive
        {...{
          ...triggerProps,
          ...props,
          className: cn(
            sidebarMenuButtonVariants({ size, variant }),
            className
          ),
          "data-active": isActive,
          "data-sidebar": "menu-button",
          "data-size": size,
          "data-querylane-slot": "sidebar-menu-button",
        }}
        {...(render === undefined ? {} : { render })}
      />
    </BaseUiAgent>
  );

  const hasTooltip = Boolean(tooltip);

  if (!hasTooltip) {
    return renderButton();
  }

  const tooltipProps =
    typeof tooltip === "string" ? { children: tooltip } : tooltip;

  return (
    <Tooltip>
      <TooltipTrigger render={renderButton} />
      <TooltipContent
        align="center"
        hidden={state !== "collapsed" || isMobile || hoverRevealOpen}
        side="right"
        {...tooltipProps}
      />
    </Tooltip>
  );
};

const SidebarMenuAction = ({
  className,
  render,
  showOnHover = false,
  ...props
}: ComponentProps<typeof SidebarButtonPrimitive> & {
  showOnHover?: boolean;
}) => (
  <BaseUiAgent kind="button">
    <SidebarButtonPrimitive
      {...{
        ...props,
        className: cn(
          "absolute top-1.5 right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden transition-transform group-data-[collapsible=icon]:hidden peer-hover/menu-button:text-sidebar-accent-foreground peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 after:absolute after:-inset-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 md:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
          showOnHover &&
            "group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 peer-data-active/menu-button:text-sidebar-accent-foreground aria-expanded:opacity-100 md:opacity-0",
          className
        ),
        "data-sidebar": "menu-action",
        "data-querylane-slot": "sidebar-menu-action",
      }}
      {...(render === undefined ? {} : { render })}
    />
  </BaseUiAgent>
);

const SidebarMenuBadge = ({ className, ...props }: ComponentProps<"div">) => (
  <div
    className={cn(
      "pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium text-sidebar-foreground tabular-nums select-none group-data-[collapsible=icon]:hidden peer-hover/menu-button:text-sidebar-accent-foreground peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 peer-data-active/menu-button:text-sidebar-accent-foreground",
      className
    )}
    data-querylane-slot="sidebar-menu-badge"
    data-sidebar="menu-badge"
    {...props}
  />
);

const SidebarMenuSkeleton = ({
  className,
  showIcon = false,
  ...props
}: ComponentProps<"div"> & {
  showIcon?: boolean;
}) => {
  const { width } = useMountResource(() => ({
    width: `${Math.floor(Math.random() * SKELETON_WIDTH_RANGE_PERCENT) + SKELETON_MIN_WIDTH_PERCENT}%`,
  }));

  return (
    <div
      className={cn("flex h-8 items-center gap-2 rounded-md px-2", className)}
      data-querylane-slot="sidebar-menu-skeleton"
      data-sidebar="menu-skeleton"
      {...props}
    >
      {showIcon ? (
        <Skeleton
          className="size-4 rounded-md"
          data-sidebar="menu-skeleton-icon"
        />
      ) : null}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={{
          "--skeleton-width": width,
        }}
      />
    </div>
  );
};

export {
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
};
