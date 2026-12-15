import type { PageSize } from "@/lib/pagination";
import { PAGE_SIZE_OPTIONS } from "@/lib/pagination";

const POLICY_PAGE_SIZE_OPTIONS = PAGE_SIZE_OPTIONS;

type PolicyPageSize = PageSize;

const isPolicyPageSize = (value: number): value is PolicyPageSize =>
  POLICY_PAGE_SIZE_OPTIONS.some((pageSize) => pageSize === value);

export type { PolicyPageSize };

export { isPolicyPageSize, POLICY_PAGE_SIZE_OPTIONS };
