import { cn } from "cn";

const Skeleton = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div
    className={cn("animate-pulse rounded-md bg-muted", className)}
    data-querylane-slot="skeleton"
    {...props}
  />
);

export { Skeleton };
