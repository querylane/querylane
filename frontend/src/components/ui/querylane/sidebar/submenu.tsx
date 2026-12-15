import type { PartProps } from "@ui-sdk/react/primitive";
import { renderElement } from "@ui-sdk/react/primitive";
import { cn } from "cn";
import type { ComponentProps } from "react";

const SidebarMenuSub = ({ className, ...props }: ComponentProps<"ul">) => (
  <ul
    className={cn(
      "mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l border-sidebar-border px-2.5 py-0.5 group-data-[collapsible=icon]:hidden",
      className
    )}
    data-querylane-slot="sidebar-menu-sub"
    data-sidebar="menu-sub"
    {...props}
  />
);

const SidebarMenuSubItem = ({ className, ...props }: ComponentProps<"li">) => (
  <li
    className={cn("group/menu-sub-item relative", className)}
    data-querylane-slot="sidebar-menu-sub-item"
    data-sidebar="menu-sub-item"
    {...props}
  />
);

const SidebarMenuSubButton = ({
  render,
  size = "md",
  isActive = false,
  className,
  ...props
}: PartProps<"a"> &
  ComponentProps<"a"> & {
    size?: "sm" | "md";
    isActive?: boolean;
  }) =>
  renderElement(
    "a",
    {
      ...props,
      className: cn(
        "flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 text-sidebar-foreground ring-sidebar-ring outline-hidden group-data-[collapsible=icon]:hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[size=md]:text-sm data-[size=sm]:text-xs data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-sidebar-accent-foreground",
        className
      ),
      "data-active": isActive,
      "data-sidebar": "menu-sub-button",
      "data-size": size,
      "data-querylane-slot": "sidebar-menu-sub-button",
    },
    render,
    {
      active: isActive,
      sidebar: "menu-sub-button",
      size,
      slot: "sidebar-menu-sub-button",
    }
  );

export { SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem };
