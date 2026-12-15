import { cn } from "cn";
import { Search, X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/buttons/button";
import { Input } from "@/components/ui/forms/input";
import { DataTableFacetedFilter } from "@/components/ui/tables/data-table/facet-filter";
import type {
  DataTableFilterFacet,
  DataTableFilterToolbarProps,
} from "./filter-types";

const hasMultipleMeaningfulOptions = (facet: DataTableFilterFacet) =>
  new Set(facet.options.map((option) => option.value)).size >= 2;

const DataTableFilterToolbar = ({
  className,
  dataSlot = "data-table-filter-toolbar",
  facets,
  onClearAll,
  onSearchChange,
  searchPlaceholder = "Filter...",
  searchValue,
}: DataTableFilterToolbarProps) => {
  const searchInputRef = useRef<HTMLInputElement>(null);

  const visibleFacets = facets.filter(
    (facet) => facet.selected.length > 0 || hasMultipleMeaningfulOptions(facet)
  );

  const hasActiveFilters =
    Boolean(searchValue) || facets.some((facet) => facet.selected.length > 0);

  const handleClearAll = () => {
    onClearAll();

    searchInputRef.current?.focus();
  };

  const handleFacetChange = (facet: DataTableFilterFacet, values: string[]) => {
    if (values.length === 0 && !hasMultipleMeaningfulOptions(facet)) {
      searchInputRef.current?.focus();
    }

    facet.onChange(values);
  };

  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center justify-start gap-2",
        className
      )}
      data-querylane-slot={dataSlot}
    >
      <div className="relative w-52 max-w-full shrink-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          aria-label={searchPlaceholder}
          className="h-8 pl-8 text-sm"
          name="table-filter"
          onValueChange={onSearchChange}
          placeholder={searchPlaceholder}
          ref={searchInputRef}
          value={searchValue}
        />
      </div>
      {visibleFacets.map((facet) => {
        const changeSelection = (values: string[]) => {
          handleFacetChange(facet, values);
        };

        return (
          <DataTableFacetedFilter
            key={facet.label}
            onSelectedValuesChange={changeSelection}
            options={facet.options}
            selectedValues={facet.selected}
            singleSelect={facet.singleSelect}
            title={facet.label}
          />
        );
      })}
      {hasActiveFilters ? (
        <Button
          className="h-8 px-2 text-xs"
          onClick={handleClearAll}
          size="sm"
          type="button"
          variant="ghost"
        >
          <X data-icon="inline-start" />
          Clear all
        </Button>
      ) : null}
    </div>
  );
};

export { DataTableFilterToolbar };
