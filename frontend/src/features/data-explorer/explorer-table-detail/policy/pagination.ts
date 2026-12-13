import { PAGE_SIZE_OPTIONS, type PageSize } from "@/lib/pagination";

const POLICY_PAGE_SIZE_OPTIONS = PAGE_SIZE_OPTIONS;

type PolicyPageSize = PageSize;

function isPolicyPageSize(value: number): value is PolicyPageSize {
  return POLICY_PAGE_SIZE_OPTIONS.some((pageSize) => pageSize === value);
}

export type { PolicyPageSize };

export { isPolicyPageSize, POLICY_PAGE_SIZE_OPTIONS };
