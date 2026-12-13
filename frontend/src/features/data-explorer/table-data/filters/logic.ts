const DEFAULT_FILTER_LOGIC = "and" as const;

const FILTER_LOGICS = ["and", "or"] as const;

type TableFilterLogic = (typeof FILTER_LOGICS)[number];

const FILTER_LOGIC_SET = new Set<string>(FILTER_LOGICS);

function isFilterLogic(value: string): value is TableFilterLogic {
  return FILTER_LOGIC_SET.has(value);
}

export type { TableFilterLogic };

export { DEFAULT_FILTER_LOGIC, FILTER_LOGICS, isFilterLogic };
