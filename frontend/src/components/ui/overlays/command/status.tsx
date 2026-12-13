import { CommandStatus as CommandPrimitiveStatus } from "@ui-sdk/react/command";
import { cn } from "cn";
import type * as React from "react";

function CommandStatus({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitiveStatus>) {
  return (
    <CommandPrimitiveStatus
      className={cn("px-3 py-2 text-xs text-muted-foreground", className)}
      data-querylane-slot="command-status"
      {...props}
    />
  );
}

export { CommandStatus };
