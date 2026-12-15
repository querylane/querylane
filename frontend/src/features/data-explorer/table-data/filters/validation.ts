import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { FilterColumnMeta } from "./column-operators";
import { isOperatorAllowedForColumn } from "./column-operators";
import type { TableFilterRule } from "./filter-state";
import { MAX_FILTER_RULES } from "./filter-state";
import type { FilterOperator } from "./operators";
import { FILTER_OPERATOR_META } from "./operators";
import { buildPredicate } from "./predicate";

interface InvalidFilterRule {
  id: string;
  message: string;
}

const isIncompleteFilterRule = (rule: TableFilterRule) => {
  const meta = FILTER_OPERATOR_META[rule.operator];

  if (meta.valueCount === 0) {
    return false;
  }

  if (meta.valueCount === 2) {
    return rule.value.trim() === "" || (rule.value2 ?? "").trim() === "";
  }

  return rule.value.trim() === "";
};

const expectedFilterValueDescription = (
  dataType: DataType,
  operator: FilterOperator
) => {
  if (operator === "jsonContains" || dataType === DataType.JSON) {
    return 'JSON, like {"tier":"enterprise"} or "text"';
  }

  switch (dataType) {
    case DataType.BOOLEAN: {
      return "true or false";
    }
    case DataType.INTEGER: {
      return "a whole number, like 42";
    }
    case DataType.FLOAT: {
      return "a number, like 3.14";
    }
    case DataType.DATE: {
      return "a date, like 2026-05-01";
    }
    case DataType.TIME: {
      return "a time, like 13:30:00";
    }
    case DataType.TIMESTAMP: {
      return "a timestamp, like 2026-05-01 13:30:00";
    }
    case DataType.UUID: {
      return "a UUID, like 1b4e28ba-2fa1-11d2-883f-0016d3cca427";
    }

    case DataType.UNSPECIFIED:
    case DataType.STRING:
    case DataType.BINARY:
    case DataType.ARRAY:
    case DataType.GEOMETRY:
    case DataType.UNKNOWN: {
      break;
    }
    default: {
      break;
    }
  }

  return "a valid value";
};

const getInvalidFilterRules = (
  rules: readonly TableFilterRule[],
  columns: readonly FilterColumnMeta[]
) => {
  const columnMap = new Map(
    columns.map((column) => [column.columnName, column])
  );

  return rules.slice(0, MAX_FILTER_RULES).flatMap((rule) => {
    const column = columnMap.get(rule.column);

    if (!column) {
      return [
        { id: rule.id, message: `${rule.column} is not available.` },
      ] satisfies InvalidFilterRule[];
    }

    if (isIncompleteFilterRule(rule)) {
      return [] satisfies InvalidFilterRule[];
    }

    if (!isOperatorAllowedForColumn(column, rule.operator)) {
      return [
        {
          id: rule.id,
          message: `${FILTER_OPERATOR_META[rule.operator].label} cannot be used with ${rule.column}.`,
        },
      ] satisfies InvalidFilterRule[];
    }

    if (!buildPredicate(rule, column)) {
      const expected = expectedFilterValueDescription(
        column.dataType,
        rule.operator
      );

      return [
        {
          id: rule.id,
          message: `${rule.column} expects ${expected}.`,
        },
      ] satisfies InvalidFilterRule[];
    }

    return [] satisfies InvalidFilterRule[];
  });
};

const buildFilterLabel = (rule: TableFilterRule) => {
  const operator = FILTER_OPERATOR_META[rule.operator];
  let label: string;

  if (operator.valueCount === 0) {
    label = `${rule.column} ${operator.label}`;
  } else if (operator.valueCount === 2) {
    label = `${rule.column} ${operator.label} ${rule.value} and ${rule.value2 ?? ""}`;
  } else {
    label = `${rule.column} ${operator.label} ${rule.value}`;
  }

  return rule.negated === true ? `not (${label})` : label;
};

export { buildFilterLabel, getInvalidFilterRules, isIncompleteFilterRule };
