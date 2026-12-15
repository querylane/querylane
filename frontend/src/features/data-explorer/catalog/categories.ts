import type { LucideIcon } from "lucide-react";
import { Eye, Grid3x3 } from "lucide-react";

type CategoryKey = "tables" | "views";

interface CategoryMeta {
  icon: LucideIcon;
  label: string;
  singular: string;
}

const CATEGORY_META: Record<CategoryKey, CategoryMeta> = {
  tables: { icon: Grid3x3, label: "Tables", singular: "Table" },
  views: { icon: Eye, label: "Views", singular: "View" },
};

const CATEGORY_ORDER: readonly CategoryKey[] = ["tables", "views"] as const;

const CATEGORY_KEYS = new Set<string>(CATEGORY_ORDER);

const isCategoryKey = (value: string): value is CategoryKey =>
  CATEGORY_KEYS.has(value);

export type { CategoryKey };

export { CATEGORY_META, CATEGORY_ORDER, isCategoryKey };
