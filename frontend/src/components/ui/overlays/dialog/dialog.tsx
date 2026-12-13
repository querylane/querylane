import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { XIcon } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/buttons/button";
import { BaseUiAgent } from "@/features/ui-agent/base/adapter";
import { BaseUiSafetyBoundary } from "@/features/ui-agent/base/safety";
import {
  type BaseUiSafetyProps,
  baseUiModal,
} from "@/features/ui-agent/base/safety-context";

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root> & BaseUiSafetyProps) {
  return (
    <BaseUiSafetyBoundary markers={props} modal={baseUiModal(props, true)}>
      <DialogPrimitive.Root data-querylane-slot="dialog" {...props} />
    </BaseUiSafetyBoundary>
  );
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return (
    <BaseUiAgent kind="popup">
      <DialogPrimitive.Trigger
        data-querylane-slot="dialog-trigger"
        {...props}
      />
    </BaseUiAgent>
  );
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return (
    <DialogPrimitive.Close data-querylane-slot="dialog-close" {...props} />
  );
}

function DialogOverlay({
  className,
  motion = "default",
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Backdrop> & {
  motion?: "default" | "none";
}) {
  return (
    <DialogPrimitive.Backdrop
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 supports-backdrop-filter:backdrop-blur-xs",
        motion === "default" &&
          "duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      data-querylane-slot="dialog-overlay"
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  motion = "default",
  ...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Popup>, "children"> & {
  children?: React.ReactNode;
} & {
  showCloseButton?: boolean;
  motion?: "default" | "none";
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay motion={motion} />
      <BaseUiAgent kind="popup">
        <DialogPrimitive.Popup
          className={cn(
            "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-1/2 gap-6 rounded-xl bg-popover p-6 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none sm:max-w-md",
            motion === "default" &&
              "duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className
          )}
          data-querylane-slot="dialog-content"
          {...props}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close
              data-querylane-slot="dialog-close"
              render={
                <Button
                  className="absolute top-4 right-4"
                  size="icon-sm"
                  variant="ghost"
                />
              }
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Popup>
      </BaseUiAgent>
    </DialogPrimitive.Portal>
  );
}

export { Dialog, DialogClose, DialogContent, DialogOverlay, DialogTrigger };
