import { Button as SidebarButtonPrimitive } from "@base-ui/react/button";
import { type PartProps, renderElement } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";
import { BaseUiAgent } from "@/features/ui-agent/base/adapter";
import { cn } from "@/lib/utils";
import styles from "./sidebar.module.css";

function SidebarGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      data-querylane-slot="sidebar-group"
      data-sidebar="group"
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  render,
  ...props
}: PartProps<"div"> & ComponentProps<"div">) {
  return renderElement(
    "div",
    {
      ...props,
      className: cn(
        "flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 ring-sidebar-ring outline-hidden duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        styles["groupLabel"],
        className
      ),
      "data-sidebar": "group-label",
      "data-querylane-slot": "sidebar-group-label",
    },
    render,
    {
      sidebar: "group-label",
      slot: "sidebar-group-label",
    }
  );
}

function SidebarGroupAction({
  className,
  render,
  ...props
}: ComponentProps<typeof SidebarButtonPrimitive>) {
  return (
    <BaseUiAgent kind="button">
      <SidebarButtonPrimitive
        {...{
          ...props,
          className: cn(
            "absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden transition-transform group-data-[collapsible=icon]:hidden after:absolute after:-inset-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 md:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
            className
          ),
          "data-sidebar": "group-action",
          "data-querylane-slot": "sidebar-group-action",
        }}
        {...(render === undefined ? {} : { render })}
      />
    </BaseUiAgent>
  );
}

function SidebarGroupContent({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("w-full text-sm", className)}
      data-querylane-slot="sidebar-group-content"
      data-sidebar="group-content"
      {...props}
    />
  );
}

export {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
};
