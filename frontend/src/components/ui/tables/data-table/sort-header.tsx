import type { Column, RowData, SortingState } from "@tanstack/react-table";
import { Subscribe } from "@tanstack/react-table";
import { cn } from "cn";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/buttons/button";
import type { DataTableFeatures } from "./model";

const sortedHeaderLabel = (sorted: string | false) => {
  if (sorted === "asc") {
    return "sorted ascending";
  }

  if (sorted === "desc") {
    return "sorted descending";
  }

  return "not sorted";
};

const SortableHeader = <Row extends RowData>({
  children,
  className,
  column,
}: {
  children: React.ReactNode;
  className?: string;
  column: Column<DataTableFeatures, Row>;
}) => {
  const label = typeof children === "string" ? children : "Column";

  const selectSortDirection = (sorting: SortingState) => {
    const sort = sorting.find((sortState) => sortState.id === column.id);

    if (sort === undefined) {
      return false;
    }

    return sort.desc ? "desc" : "asc";
  };

  const toggleSorting = () => {
    column.toggleSorting();
  };

  return (
    <Subscribe
      selector={selectSortDirection}
      source={column.table.atoms.sorting}
    >
      {(sorted) => {
        const sortStateLabel = sortedHeaderLabel(sorted);
        const SortIcon = sorted === "asc" ? ArrowUp : ArrowDown;

        const icon =
          sorted === false ? (
            <ChevronsUpDown
              aria-hidden="true"
              className="size-4 text-muted-foreground/75"
              data-querylane-slot="sort-indicator"
            />
          ) : (
            <SortIcon
              aria-hidden="true"
              className="size-4 text-foreground"
              data-querylane-slot="sort-indicator"
            />
          );

        return (
          <Button
            aria-label={`${label}, ${sortStateLabel}`}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 transition-colors hover:text-foreground",
              className
            )}
            onClick={toggleSorting}
            title="Sort column"
            type="button"
            variant="ghost"
          >
            {children}
            {icon}
          </Button>
        );
      }}
    </Subscribe>
  );
};

export { SortableHeader };
