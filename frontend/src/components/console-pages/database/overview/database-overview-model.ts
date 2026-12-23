import type {
  CatalogObject,
  CatalogSchema,
  DatabaseCatalogResult,
} from "@/hooks/api/database/catalog/model";

const TOP_OBJECT_ROWS = 8;
const PERCENT = 100;
const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const MS_ROUNDING_FLOOR = 10;

const toTopObjects = (catalog: DatabaseCatalogResult | undefined) => {
  if (!catalog) {
    return [] satisfies CatalogObject[];
  }

  return catalog.objects
    .filter((object) => !object.isSystem)
    .toSorted((left, right) => Number(right.sizeBytes - left.sizeBytes))
    .slice(0, TOP_OBJECT_ROWS);
};

/**
 * Schemas ordered by how much of the database they occupy, with system
 * schemas (pg_catalog, information_schema) after every user schema.
 */
const toSortedSchemas = (catalog: DatabaseCatalogResult | undefined) => {
  if (!catalog) {
    return [] satisfies CatalogSchema[];
  }

  return catalog.schemas.toSorted(
    (left, right) =>
      Number(left.isSystemSchema) - Number(right.isSystemSchema) ||
      Number(right.totalSizeBytes - left.totalSizeBytes)
  );
};

/** Clamped 0-100 share for progress meters. */
const ratioToPercent = (ratio: number) =>
  Math.max(0, Math.min(1, ratio)) * PERCENT;

const formatMs = (ms: number) => {
  if (ms >= MS_PER_MINUTE) {
    return `${(ms / MS_PER_MINUTE).toFixed(1)} min`;
  }

  if (ms >= MS_PER_SECOND) {
    return `${(ms / MS_PER_SECOND).toFixed(1)} s`;
  }

  if (ms >= MS_ROUNDING_FLOOR) {
    return `${Math.round(ms)} ms`;
  }

  return `${ms.toFixed(2)} ms`;
};

export { formatMs, ratioToPercent, toSortedSchemas, toTopObjects };
