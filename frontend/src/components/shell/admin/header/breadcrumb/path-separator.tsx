import { cn } from "@/lib/utils";

export function PathSeparator({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        "flex items-center text-lg font-light text-muted-foreground/40 select-none",
        className
      )}
    >
      /
    </span>
  );
}
