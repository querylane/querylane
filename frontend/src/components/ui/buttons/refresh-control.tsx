import { cn } from "cn";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/buttons/button";
import { useMinimumSpin } from "@/hooks/use-minimum-spin";
import { handleQueryActionError } from "@/lib/query/action-errors";

interface RefreshControlProps {
  ariaLabel?: string;
  className?: string | undefined;
  isRefreshing?: boolean | undefined;
  labelClassName?: string | undefined;
  lastFetchedLabel: string;
  onRefresh: () => Promise<unknown> | undefined;
}

/**
 * Shared "Last fetched … + refresh" control used by both the data grid toolbar
 * and the metadata-tab data tables, so the two parallel explorer surfaces keep
 * identical spin/aria-live/disabled behavior from a single source.
 */
const RefreshControl = ({
  ariaLabel = "Refresh",
  className,
  isRefreshing = false,
  labelClassName,
  lastFetchedLabel,
  onRefresh,
}: RefreshControlProps) => {
  const isSpinning = useMinimumSpin(isRefreshing);

  const refresh = async () => {
    try {
      await onRefresh();
    } catch (error) {
      handleQueryActionError(error, { action: "refresh", area: "table" });
    }
  };

  return (
    <span className={cn("flex shrink-0 items-center gap-1", className)}>
      <span
        aria-live="polite"
        className={cn("sr-only max-w-48 truncate", labelClassName)}
      >
        {lastFetchedLabel}
      </span>
      <Button
        aria-label={ariaLabel}
        disabled={isRefreshing}
        onClick={refresh}
        size="icon-xs"
        type="button"
        variant="ghost"
      >
        <RefreshCw
          aria-hidden="true"
          className={cn(
            "size-3.5",
            isSpinning && "animate-spin motion-reduce:animate-none"
          )}
        />
      </Button>
    </span>
  );
};

export { RefreshControl };
