import type { ListColumnOption } from "@/lib/lists/column-options";

export const PARTITION_COLUMNS = [
  { id: "partition", label: "Partition", required: true },
  { id: "bounds", label: "Bounds" },
  { id: "rows", label: "Est. rows" },
  { id: "size", label: "Size" },
  { id: "share", label: "Share of rows" },
] satisfies ListColumnOption[];
