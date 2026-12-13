import {
  ownerFilterLabel,
  ownerFilterValue,
  uniqueSortedOptions,
} from "@/components/console-pages/database/overview/overview-facet-helpers";
import type { FacetedFilterOption } from "@/components/ui/tables/data-table/facet-types";

interface CatalogSchemaFacetRow {
  isSystemSchema: boolean;
  owner: string;
}

interface CatalogSchemaFacetFilters {
  kindFilters: string[];
  ownerFilters: string[];
}

const CATALOG_SCHEMA_KIND_OPTIONS = [
  { label: "User", value: "user" },
  { label: "System", value: "system" },
] as const satisfies FacetedFilterOption[];

function catalogSchemaKindValue(schema: CatalogSchemaFacetRow) {
  return schema.isSystemSchema ? "system" : "user";
}

function presentCatalogSchemaKindOptions(schemas: CatalogSchemaFacetRow[]) {
  const presentKinds = new Set(
    schemas.map((value) => catalogSchemaKindValue(value))
  );

  return CATALOG_SCHEMA_KIND_OPTIONS.filter((option) =>
    presentKinds.has(option.value)
  );
}

function presentCatalogSchemaOwnerOptions(schemas: CatalogSchemaFacetRow[]) {
  return uniqueSortedOptions(
    schemas.map((value) => ownerFilterValue(value)),
    ownerFilterLabel
  );
}

function filterCatalogSchemasByFacets<RowType extends CatalogSchemaFacetRow>({
  kindFilters,
  ownerFilters,
  schemas,
}: CatalogSchemaFacetFilters & { schemas: RowType[] }) {
  const kindFilterSet = new Set(kindFilters);
  const ownerFilterSet = new Set(ownerFilters);

  return schemas.filter((schema) => {
    if (
      kindFilters.length > 0 &&
      !kindFilterSet.has(catalogSchemaKindValue(schema))
    ) {
      return false;
    }

    if (
      ownerFilters.length > 0 &&
      !ownerFilterSet.has(ownerFilterValue(schema))
    ) {
      return false;
    }

    return true;
  });
}

export type { CatalogSchemaFacetRow };

export {
  filterCatalogSchemasByFacets,
  presentCatalogSchemaKindOptions,
  presentCatalogSchemaOwnerOptions,
};
