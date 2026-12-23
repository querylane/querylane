import { cn } from "cn";
import { SearchX } from "lucide-react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/querylane/content/empty";

interface SearchEmptyStateProps {
  className?: string;
  presentation?:
    | "search"
    | "search-compact"
    | "search-header"
    | "search-bordered"
    | "search-rounded";
  resourceName?: string;
}

const SearchEmptyState = ({
  className,
  resourceName = "results",
  presentation = "search",
}: SearchEmptyStateProps) => (
  <Empty
    className={cn("min-h-24", className)}
    data-querylane-slot="search-empty-state"
    presentation={presentation}
  >
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <SearchX aria-hidden={true} />
      </EmptyMedia>
      <EmptyTitle>No {resourceName} found</EmptyTitle>
      <EmptyDescription>Try a different search or filter.</EmptyDescription>
    </EmptyHeader>
  </Empty>
);

export { SearchEmptyState };
