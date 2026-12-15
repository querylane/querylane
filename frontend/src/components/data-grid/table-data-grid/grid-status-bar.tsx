import { cn } from "cn";
import { TriangleExclamationPoint } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Badge } from "@/components/ui/querylane/content/badge";
import type { GridStatusItem } from "@/features/data-explorer/table-data/grid-status";

const GridStatusBar = ({
  className,
  items,
}: {
  className?: string | undefined;
  items: GridStatusItem[];
}) => {
  if (items.length === 0) {
    return null;
  }

  return (
    <output
      aria-label="Grid status"
      className={cn(
        "flex min-h-8 flex-wrap items-center gap-1.5 border-t pt-2 text-xs",
        className
      )}
    >
      {items.map((item) => (
        <GridStatusBadge item={item} key={item.id} />
      ))}
    </output>
  );
};

const GridStatusBadge = ({ item }: { item: GridStatusItem }) => (
  <Tooltip>
    <TooltipTrigger render={<span />}>
      <Badge presentation="error" variant="outline">
        <TriangleExclamationPoint className="size-3" />
        {item.label}
      </Badge>
    </TooltipTrigger>
    <TooltipContent>{item.description}</TooltipContent>
  </Tooltip>
);

export { GridStatusBar };
