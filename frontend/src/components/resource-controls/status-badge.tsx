import { cva } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

const statusBadgeVariants = cva(
  "inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        success:
          "border-transparent bg-positive-500/15 text-positive-700 dark:text-positive-300",
        warning:
          "border-warning-500/40 bg-warning-500/15 text-warning-700 dark:text-warning-300",
      },
    },
  }
);

const StatusBadge = ({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & {
  variant: "success" | "warning";
}) => (
  <span
    className={cn(statusBadgeVariants({ variant }), className)}
    data-querylane-slot="status-badge"
    {...props}
  />
);

export { StatusBadge };
