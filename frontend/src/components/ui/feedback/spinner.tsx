import { cn } from "cn";
import { Loader2Icon } from "lucide-react";

const Spinner = ({
  "aria-hidden": ariaHidden,
  "aria-label": label = "Loading",
  className,
  ...props
}: React.ComponentProps<"svg">) => (
  <>
    <output aria-hidden={ariaHidden} aria-label={label} className="sr-only" />
    <Loader2Icon
      aria-hidden="true"
      className={cn("size-4 animate-spin", className)}
      data-querylane-slot="spinner"
      {...props}
    />
  </>
);

export { Spinner };
