import type { CatalogObjectKindRow } from "@/components/console-pages/database/overview/catalog-object-kind";
import { catalogObjectKindValue } from "@/components/console-pages/database/overview/catalog-object-kind";
import {
  matchesSelectedFacet,
  ownerFilterLabel,
  ownerFilterValue,
  schemaFilterLabel,
  schemaFilterValue,
  uniqueSortedOptions,
} from "@/components/console-pages/database/overview/overview-facet-helpers";
import type { FacetedFilterOption } from "@/components/ui/tables/data-table/facet-types";

interface CatalogObjectFacetRow extends CatalogObjectKindRow {
  isSystem: boolean;
  owner: string;
  schemaId: string;
}

interface CatalogObjectFacetFilters {
  kindFilters: string[];
  ownerFilters: string[];
  schemaFilters: string[];
  systemFilters: string[];
}

const CATALOG_OBJECT_KIND_OPTIONS = [
  { label: "Tables", value: "table" },
  { label: "Temporary tables", value: "temporary-table" },
  { label: "External tables", value: "external-table" },
  { label: "Partitioned tables", value: "partitioned-table" },
  { label: "Views", value: "view" },
  { label: "Materialized views", value: "materialized-view" },
] as const satisfies FacetedFilterOption[];

const CATALOG_OBJECT_SYSTEM_OPTIONS = [
  { label: "User", value: "user" },
  { label: "System", value: "system" },
] as const satisfies FacetedFilterOption[];

const catalogObjectSystemValue = (object: CatalogObjectFacetRow) =>
  object.isSystem ? "system" : "user";

const presentCatalogObjectKindOptions = (objects: CatalogObjectKindRow[]) => {
  const presentKinds = new Set(
    objects.map((value) => catalogObjectKindValue(value))
  );

  return CATALOG_OBJECT_KIND_OPTIONS.filter((option) =>
    presentKinds.has(option.value)
  );
};

const presentCatalogObjectSchemaOptions = (objects: CatalogObjectFacetRow[]) =>
  uniqueSortedOptions(
    objects.map((value) => schemaFilterValue(value)),
    schemaFilterLabel
  );

const presentCatalogObjectSystemOptions = (
  objects: CatalogObjectFacetRow[]
) => {
  const presentKinds = new Set(
    objects.map((value) => catalogObjectSystemValue(value))
  );

  return CATALOG_OBJECT_SYSTEM_OPTIONS.filter((option) =>
    presentKinds.has(option.value)
  );
};

const presentCatalogObjectOwnerOptions = (objects: CatalogObjectFacetRow[]) =>
  uniqueSortedOptions(
    objects.map((value) => ownerFilterValue(value)),
    ownerFilterLabel
  );

const filterCatalogObjectsByFacets = <RowType extends CatalogObjectFacetRow>({
  kindFilters,
  objects,
  ownerFilters,
  schemaFilters,
  systemFilters,
}: CatalogObjectFacetFilters & { objects: RowType[] }) => {
  const kindFilterSet = new Set(kindFilters);
  const ownerFilterSet = new Set(ownerFilters);
  const schemaFilterSet = new Set(schemaFilters);
  const systemFilterSet = new Set(systemFilters);

  return objects.filter((object) => {
    const matchesKind = matchesSelectedFacet(
      kindFilterSet,
      kindFilters.length,
      catalogObjectKindValue(object)
    );

    const matchesSystem = matchesSelectedFacet(
      systemFilterSet,
      systemFilters.length,
      catalogObjectSystemValue(object)
    );

    const matchesSchema = matchesSelectedFacet(
      schemaFilterSet,
      schemaFilters.length,
      schemaFilterValue(object)
    );

    const matchesOwner = matchesSelectedFacet(
      ownerFilterSet,
      ownerFilters.length,
      ownerFilterValue(object)
    );

    return matchesKind && matchesSystem && matchesSchema && matchesOwner;
  });
};

export type { CatalogObjectFacetRow };

export {
  filterCatalogObjectsByFacets,
  presentCatalogObjectKindOptions,
  presentCatalogObjectOwnerOptions,
  presentCatalogObjectSchemaOptions,
  presentCatalogObjectSystemOptions,
};
