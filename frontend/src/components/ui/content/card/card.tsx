import { cn } from "cn";
import type * as React from "react";

const Card = ({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm" }) => (
  <div
    className={cn(
      "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-xl bg-card py-(--card-spacing) text-sm text-card-foreground shadow-xs ring-1 ring-foreground/10 [--card-spacing:--spacing(6)] has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
      className
    )}
    data-querylane-slot="card"
    data-size={size}
    {...props}
  />
);

const CardContent = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn("flex flex-col gap-3 px-(--card-spacing)", className)}
    data-querylane-slot="card-content"
    {...props}
  />
);

const CardFooter = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "flex items-center rounded-b-xl px-(--card-spacing) [.border-t]:pt-(--card-spacing)",
      className
    )}
    data-querylane-slot="card-footer"
    {...props}
  />
);

export { Card, CardContent, CardFooter };
