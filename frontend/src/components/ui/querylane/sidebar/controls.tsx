import { cn } from "cn";
import { PanelLeftIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Input } from "@/components/ui/forms/input";
import { Button } from "@/components/ui/querylane/buttons/button";
import { useSidebar } from "@/components/ui/querylane/sidebar/context";
import { handleAsyncAction } from "@/lib/ui-action";

const SidebarTrigger = ({
  className,
  onClick,
  ...props
}: ComponentProps<typeof Button>) => {
  const { toggleSidebar } = useSidebar();

  return (
    <Button
      className={cn(className)}
      data-querylane-slot="sidebar-trigger"
      data-sidebar="trigger"
      onClick={handleAsyncAction(async (event, details) => {
        await onClick?.(event, details);

        toggleSidebar();
      })}
      size="icon-sm"
      variant="ghost"
      {...props}
    >
      <PanelLeftIcon />
      <span className="sr-only">Toggle Sidebar</span>
    </Button>
  );
};

const SidebarRail = ({
  className,
  ...props
}: ComponentProps<typeof Button>) => {
  const { toggleSidebar } = useSidebar();

  return (
    <Button
      aria-label="Toggle Sidebar"
      className={cn(
        "absolute inset-y-0 z-20 hidden w-4 transition-all ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:inset-s-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex ltr:-translate-x-1/2 rtl:-translate-x-1/2",
        "in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize",
        "group-data-[side=left]:group-data-[state=collapsed]:cursor-e-resize group-data-[side=right]:group-data-[state=collapsed]:cursor-w-resize",
        "group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full hover:group-data-[collapsible=offcanvas]:bg-sidebar",
        "group-data-[side=left]:group-data-[collapsible=offcanvas]:-right-2",
        "group-data-[side=right]:group-data-[collapsible=offcanvas]:-left-2",
        "h-auto rounded-none border-0 bg-transparent p-0 text-inherit shadow-none hover:bg-transparent",
        className
      )}
      data-querylane-slot="sidebar-rail"
      data-sidebar="rail"
      onClick={toggleSidebar}
      tabIndex={-1}
      title="Toggle Sidebar"
      type="button"
      variant="ghost"
      {...props}
    />
  );
};

const SidebarInput = ({
  className,
  ...props
}: ComponentProps<typeof Input>) => (
  <Input
    className={cn("h-8 w-full bg-background shadow-none", className)}
    data-querylane-slot="sidebar-input"
    data-sidebar="input"
    {...props}
  />
);

export { SidebarInput, SidebarRail, SidebarTrigger };
