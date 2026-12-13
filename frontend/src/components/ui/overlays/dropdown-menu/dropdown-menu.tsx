"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "cn";
import { BaseUiAgent } from "@/features/ui-agent/base/adapter";
import { BaseUiSafetyBoundary } from "@/features/ui-agent/base/safety";
import {
  type BaseUiSafetyProps,
  baseUiModal,
  useBaseUiModal,
  useBaseUiSafety,
} from "@/features/ui-agent/base/safety-context";

function DropdownMenu({
  ...props
}: MenuPrimitive.Root.Props & BaseUiSafetyProps) {
  return (
    <BaseUiSafetyBoundary markers={props} modal={baseUiModal(props, true)}>
      <MenuPrimitive.Root data-querylane-slot="dropdown-menu" {...props} />
    </BaseUiSafetyBoundary>
  );
}

function DropdownMenuPortal({ ...props }: MenuPrimitive.Portal.Props) {
  return (
    <MenuPrimitive.Portal
      data-querylane-slot="dropdown-menu-portal"
      {...props}
    />
  );
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return (
    <BaseUiAgent kind="popup">
      <MenuPrimitive.Trigger
        data-querylane-slot="dropdown-menu-trigger"
        {...props}
      />
    </BaseUiAgent>
  );
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  anchor,
  side = "bottom",
  sideOffset = 4,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "side" | "sideOffset"
  >) {
  const modal = useBaseUiModal();
  const safety = useBaseUiSafety(props);

  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50 outline-none"
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            "z-50 max-h-(--available-height) w-(--anchor-width) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:overflow-hidden data-closed:fade-out-0 data-closed:zoom-out-95",
            className
          )}
          data-querylane-modal={modal ? "" : undefined}
          data-querylane-slot="dropdown-menu-content"
          {...props}
          {...safety}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuTrigger,
};
