import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { cn } from "cn";

const ProgressAccessibleName = ProgressPrimitive.Label;

const Progress = ({
  className,
  children,
  value,
  ...props
}: ProgressPrimitive.Root.Props) => (
  <ProgressPrimitive.Root
    className={cn("flex flex-wrap gap-3", className)}
    data-querylane-slot="progress"
    value={value}
    {...props}
  >
    {children}
    <ProgressTrack>
      <ProgressIndicator />
    </ProgressTrack>
  </ProgressPrimitive.Root>
);

const ProgressTrack = ({
  className,
  ...props
}: ProgressPrimitive.Track.Props) => (
  <ProgressPrimitive.Track
    className={cn(
      "relative flex h-1.5 w-full items-center overflow-x-hidden rounded-full bg-muted",
      className
    )}
    data-querylane-slot="progress-track"
    {...props}
  />
);

const ProgressIndicator = ({
  className,
  ...props
}: ProgressPrimitive.Indicator.Props) => (
  <ProgressPrimitive.Indicator
    className={cn("h-full bg-primary transition-all", className)}
    data-querylane-slot="progress-indicator"
    {...props}
  />
);

const ProgressLabel = ({
  className,
  ...props
}: ProgressPrimitive.Label.Props) => (
  <ProgressAccessibleName
    className={cn("text-sm font-medium", className)}
    data-querylane-slot="progress-label"
    {...props}
  />
);

const ProgressValue = ({
  className,
  ...props
}: ProgressPrimitive.Value.Props) => (
  <ProgressPrimitive.Value
    className={cn(
      "ml-auto text-sm text-muted-foreground tabular-nums",
      className
    )}
    data-querylane-slot="progress-value"
    {...props}
  />
);

export {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
};
