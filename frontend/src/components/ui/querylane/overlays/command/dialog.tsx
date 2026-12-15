import { cn } from "cn";
import type { ComponentProps } from "react";
import type { CommandDialog as BaseCommandDialog } from "@/components/ui/overlays/command/dialog";
import { Dialog, DialogContent } from "@/components/ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlays/dialog/layout";

const CommandDialog = ({
  title = "Command palette",
  description = "Search for a command to run…",
  children,
  className,
  showCloseButton = false,
  presentation,
  ...props
}: ComponentProps<typeof BaseCommandDialog> & { presentation?: "palette" }) => (
  <Dialog {...props}>
    <DialogContent
      className={cn(
        "top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0",
        presentation === "palette" &&
          "top-[14%] w-[600px] max-w-[calc(100%-2.5rem)] gap-0 border border-border shadow-lg sm:max-w-[600px]",
        className
      )}
      showCloseButton={showCloseButton}
    >
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
);

export { CommandDialog };
