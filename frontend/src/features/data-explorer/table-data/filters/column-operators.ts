import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { FilterOperator } from "./operators";
import { FILTER_OPERATORS } from "./operators";

interface FilterColumnMeta {
  columnName: string;
  dataType: DataType;
  rawType?: string | undefined;
}

const BOOLEAN_IDENTITY_OPERATORS = new Set<FilterOperator>([
  "isTrue",
  "isFalse",
  "isUnknown",
]);

const TEXT_OPERATORS: readonly FilterOperator[] = FILTER_OPERATORS.filter(
  (operator) =>
    operator !== "jsonContains" && !BOOLEAN_IDENTITY_OPERATORS.has(operator)
);

const ORDERABLE_OPERATORS: readonly FilterOperator[] = [
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "notIn",
  "isNull",
  "isNotNull",
  "isDistinct",
  "between",
];

const LEGACY_JSON_ARRAY_OPERATORS: readonly FilterOperator[] =
  ORDERABLE_OPERATORS.filter((operator) => operator !== "isDistinct");

const BOOLEAN_OPERATORS: readonly FilterOperator[] = [
  "eq",
  "ne",
  "in",
  "notIn",
  "isNull",
  "isNotNull",
  "isTrue",
  "isFalse",
  "isUnknown",
  "isDistinct",
];

const JSON_OPERATORS: readonly FilterOperator[] = [
  "eq",
  "ne",
  "jsonContains",
  "isNull",
  "isNotNull",
  "isDistinct",
];

const LEGACY_JSON_OPERATORS: readonly FilterOperator[] = JSON_OPERATORS.filter(
  (operator) => operator !== "isDistinct"
);

const OPERATOR_SET_CACHE = new Map<
  readonly FilterOperator[],
  ReadonlySet<FilterOperator>
>();

const isOperatorAllowedForColumn = (
  column: FilterColumnMeta | undefined,
  operator: FilterOperator
) => {
  const operators = getOperatorsForColumn(column);
  let operatorSet = OPERATOR_SET_CACHE.get(operators);

  if (!operatorSet) {
    operatorSet = new Set(operators);

    OPERATOR_SET_CACHE.set(operators, operatorSet);
  }

  return operatorSet.has(operator);
};

const getOperatorsForColumn = (column: FilterColumnMeta | undefined) => {
  if (!column) {
    return FILTER_OPERATORS;
  }

  switch (column.dataType) {
    case DataType.JSON: {
      return column.rawType?.trim().toLowerCase() === "jsonb"
        ? JSON_OPERATORS
        : LEGACY_JSON_OPERATORS;
    }
    case DataType.BOOLEAN: {
      return BOOLEAN_OPERATORS;
    }
    case DataType.INTEGER:
    case DataType.FLOAT:
    case DataType.DATE:
    case DataType.TIME:
    case DataType.TIMESTAMP:
    case DataType.UUID:
    case DataType.BINARY:
    case DataType.GEOMETRY: {
      return ORDERABLE_OPERATORS;
    }
    case DataType.ARRAY: {
      return column.rawType?.trim().toLowerCase().startsWith("json[") === true
        ? LEGACY_JSON_ARRAY_OPERATORS
        : ORDERABLE_OPERATORS;
    }

    case DataType.UNSPECIFIED:
    case DataType.STRING:
    case DataType.UNKNOWN: {
      break;
    }
    default: {
      break;
    }
  }

  return TEXT_OPERATORS;
};

export type { FilterColumnMeta };

export { getOperatorsForColumn, isOperatorAllowedForColumn };
