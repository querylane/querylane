import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { cn } from "cn";
import { ProgressTrack as BaseProgressTrack } from "@/components/ui/feedback/progress";

type ProgressVariant = "default" | "warning";

const progressIndicatorVariants: Record<ProgressVariant, string> = {
  default: "bg-primary",
  warning: "bg-warning-500",
};

const Progress = ({
  className,
  children,
  variant = "default",
  density = "default",
  value,
  ...props
}: ProgressPrimitive.Root.Props & {
  variant?: ProgressVariant;
  density?: "default" | "compact";
}) => (
  <ProgressPrimitive.Root
    className={cn(
      "flex flex-wrap",
      density === "compact" ? "gap-0" : "gap-3",
      className
    )}
    data-querylane-slot="progress"
    value={value}
    {...props}
  >
    {children}
    <BaseProgressTrack>
      <ProgressIndicator variant={variant} />
    </BaseProgressTrack>
  </ProgressPrimitive.Root>
);

const ProgressIndicator = ({
  className,
  variant = "default",
  ...props
}: ProgressPrimitive.Indicator.Props & { variant?: ProgressVariant }) => (
  <ProgressPrimitive.Indicator
    className={cn(
      "h-full transition-all",
      progressIndicatorVariants[variant],
      className
    )}
    data-querylane-slot="progress-indicator"
    {...props}
  />
);

export { Progress, ProgressIndicator };
