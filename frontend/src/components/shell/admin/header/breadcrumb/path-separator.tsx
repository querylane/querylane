import { cn } from "cn";

export const PathSeparator = ({
  className,
}: {
  className?: string | undefined;
}) => (
  <span
    className={cn(
      "flex items-center text-lg font-light text-muted-foreground/40 select-none",
      className
    )}
  >
    /
  </span>
);
