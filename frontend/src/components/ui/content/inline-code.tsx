import { cn } from "cn";
import type * as React from "react";

const InlineCode = ({ className, ...props }: React.ComponentProps<"code">) => (
  <code
    className={cn(
      "rounded bg-muted px-1.5 py-0.5 font-mono text-sm",
      className
    )}
    {...props}
  />
);

export { InlineCode };
