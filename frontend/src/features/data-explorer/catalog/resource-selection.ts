import type { CategoryKey } from "./categories";

/** Concrete object type behind a tree row; refines the category icon. */
type ResourceObjectType = "table" | "partitioned" | "view" | "materialized";

interface SchemaSelection {
  kind: "schema";
}

interface ResourceSelection {
  category: CategoryKey;
  kind: "resource";
  name: string;
}

type Selection = SchemaSelection | ResourceSelection;

interface ResourceItem {
  badge?:
    | { label: string; tone: "amber" | "blue" | "muted" | "violet" }
    | undefined;
  name: string;
  objectType?: ResourceObjectType | undefined;
  sizeLabel?: string | undefined;
}

export type { ResourceItem, ResourceObjectType, Selection };
