import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { cn } from "cn";
import { BaseUiAgent } from "@/features/ui-agent/base/adapter";
import { BaseUiSafetyBoundary } from "@/features/ui-agent/base/safety";
import { baseUiModal } from "@/features/ui-agent/base/safety-context";
import styles from "./drawer.module.css";

const { backdrop: backdropClass, popup: popupClass } = styles;

const Drawer = (
  props: Omit<DrawerPrimitive.Root.Props, "swipeDirection"> & {
    swipeDirection: "left" | "right";
  }
) => (
  <BaseUiSafetyBoundary markers={props} modal={baseUiModal(props, true)}>
    <DrawerPrimitive.Root {...props} />
  </BaseUiSafetyBoundary>
);

const DrawerContent = ({
  className,
  children,
  ...props
}: DrawerPrimitive.Popup.Props) => (
  <DrawerPrimitive.Portal>
    <DrawerPrimitive.Backdrop
      className={cn(
        "fixed inset-0 z-50 bg-background/80 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:transition-none motion-reduce:transition-none",
        backdropClass
      )}
      data-querylane-slot="drawer-overlay"
    />
    <DrawerPrimitive.Viewport
      className="fixed inset-0 z-50"
      data-querylane-slot="drawer-viewport"
    >
      <BaseUiAgent kind="popup">
        <DrawerPrimitive.Popup
          className={cn(
            "fixed inset-y-0 flex h-full w-3/4 translate-x-(--drawer-swipe-movement-x) flex-col bg-popover text-popover-foreground shadow-lg sm:max-w-sm",
            "transition-transform duration-200 data-swiping:transition-none motion-reduce:transition-none",
            "data-[swipe-direction=left]:left-0 data-[swipe-direction=left]:border-r data-[swipe-direction=right]:right-0 data-[swipe-direction=right]:border-l",
            "data-[swipe-direction=left]:data-ending-style:-translate-x-full data-[swipe-direction=left]:data-starting-style:-translate-x-full",
            "data-[swipe-direction=right]:data-ending-style:translate-x-full data-[swipe-direction=right]:data-starting-style:translate-x-full",
            popupClass,
            className
          )}
          data-querylane-slot="drawer-content"
          {...props}
        >
          {children}
        </DrawerPrimitive.Popup>
      </BaseUiAgent>
    </DrawerPrimitive.Viewport>
  </DrawerPrimitive.Portal>
);

const DrawerTitle = (props: DrawerPrimitive.Title.Props) => (
  <DrawerPrimitive.Title {...props} />
);

const DrawerDescription = (props: DrawerPrimitive.Description.Props) => (
  <DrawerPrimitive.Description {...props} />
);

export { Drawer, DrawerContent, DrawerDescription, DrawerTitle };
