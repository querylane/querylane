"use client";

import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { cn } from "cn";
import { BaseUiAgent } from "@/features/ui-agent/base/adapter";
import { BaseUiSafetyBoundary } from "@/features/ui-agent/base/safety";
import {
  type BaseUiSafetyProps,
  baseUiModal,
} from "@/features/ui-agent/base/safety-context";

function AlertDialog({
  ...props
}: AlertDialogPrimitive.Root.Props & BaseUiSafetyProps) {
  return (
    <BaseUiSafetyBoundary markers={props} modal={baseUiModal(props, true)}>
      <AlertDialogPrimitive.Root
        data-querylane-slot="alert-dialog"
        {...props}
      />
    </BaseUiSafetyBoundary>
  );
}

function AlertDialogTrigger({ ...props }: AlertDialogPrimitive.Trigger.Props) {
  return (
    <BaseUiAgent kind="popup">
      <AlertDialogPrimitive.Trigger
        data-querylane-slot="alert-dialog-trigger"
        {...props}
      />
    </BaseUiAgent>
  );
}

function AlertDialogPortal({ ...props }: AlertDialogPrimitive.Portal.Props) {
  return (
    <AlertDialogPrimitive.Portal
      data-querylane-slot="alert-dialog-portal"
      {...props}
    />
  );
}

function AlertDialogOverlay({
  className,
  ...props
}: AlertDialogPrimitive.Backdrop.Props) {
  return (
    <AlertDialogPrimitive.Backdrop
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      data-querylane-slot="alert-dialog-overlay"
      {...props}
    />
  );
}

function AlertDialogContent({
  className,
  size = "default",
  ...props
}: AlertDialogPrimitive.Popup.Props & {
  size?: "default" | "sm";
}) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <BaseUiAgent kind="popup">
        <AlertDialogPrimitive.Popup
          className={cn(
            "group/alert-dialog-content fixed top-1/2 left-1/2 z-50 grid w-full -translate-1/2 gap-6 rounded-xl bg-popover p-6 text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none data-[size=default]:max-w-xs data-[size=sm]:max-w-xs data-[size=default]:sm:max-w-lg data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className
          )}
          data-querylane-slot="alert-dialog-content"
          data-size={size}
          {...props}
        />
      </BaseUiAgent>
    </AlertDialogPortal>
  );
}

export {
  AlertDialog,
  AlertDialogContent,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTrigger,
};
