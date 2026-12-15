import { FilterToggle } from "@/components/ui/querylane/tables/filter-toggle";

interface MapFacetFiltersProps<Kind extends string> {
  filters: readonly {
    kind: Kind;
    label: string;
    description: string;
  }[];
  idPrefix: string;
  onToggle: (kind: Kind, checked: boolean) => void;
  visibility: Record<Kind, boolean>;
}

export const MapFacetFilters = <Kind extends string>({
  filters,
  idPrefix,
  visibility,
  onToggle,
}: MapFacetFiltersProps<Kind>) => (
  <div className="grid gap-2">
    {filters.map((filter) => {
      const toggleFacet = (checked: boolean) => {
        onToggle(filter.kind, checked);
      };

      return (
        <FilterToggle
          checked={visibility[filter.kind]}
          description={filter.description}
          id={`${idPrefix}-${filter.kind}`}
          key={filter.kind}
          label={filter.label}
          onCheckedChange={toggleFacet}
        />
      );
    })}
  </div>
);
