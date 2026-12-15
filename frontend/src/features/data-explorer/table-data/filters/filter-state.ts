import type { TableFilterLogic } from "./logic";
import type { FilterOperator } from "./operators";

const MAX_FILTER_RULES = 64;

interface TableFilterState {
  logic: TableFilterLogic;
  rules: TableFilterRule[];
}

interface TableFilterRule {
  column: string;
  id: string;
  /** Joins this rule to the preceding rule. The first rule ignores it. */
  logic?: TableFilterLogic | undefined;
  negated?: boolean | undefined;
  operator: FilterOperator;
  value: string;
  value2?: string | undefined;
}

const createFilterRule = (column = "", logic?: TableFilterLogic) =>
  ({
    column,
    id: crypto.randomUUID?.() ?? `filter-${Date.now()}`,
    ...(logic === undefined ? {} : { logic }),
    operator: "eq",
    value: "",
  }) satisfies TableFilterRule;

const filterRulesForColumnNames = (
  rules: readonly TableFilterRule[],
  columnNames: readonly string[]
) => {
  const allowed = new Set(columnNames);

  return rules.filter((rule) => allowed.has(rule.column));
};

const filterStateForColumnNames = (
  state: Readonly<TableFilterState>,
  columnNames: readonly string[]
) =>
  ({
    logic: state.logic,
    rules: filterRulesForColumnNames(state.rules, columnNames),
  }) satisfies TableFilterState;

export type { TableFilterRule, TableFilterState };

export {
  createFilterRule,
  filterRulesForColumnNames,
  filterStateForColumnNames,
  MAX_FILTER_RULES,
};
