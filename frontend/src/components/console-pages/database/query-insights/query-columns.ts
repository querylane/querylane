"use client";

import type { ListColumnOption } from "@/lib/lists/column-options";

const TOP_QUERY_COLUMNS = [
  { id: "query", label: "Query", required: true },
  { id: "calls", label: "Calls" },
  { id: "mean", label: "Mean" },
  { id: "total", label: "Total" },
  { id: "relative", label: "Relative" },
] satisfies ListColumnOption[];

export { TOP_QUERY_COLUMNS };
