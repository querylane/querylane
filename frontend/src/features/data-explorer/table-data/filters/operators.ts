import { RowPredicate_Operator } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const FILTER_OPERATORS = [
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "like",
  "ilike",
  "match",
  "imatch",
  "in",
  "notIn",
  "isNull",
  "isNotNull",
  "isTrue",
  "isFalse",
  "isUnknown",
  "isDistinct",
  "between",
  "jsonContains",
] as const;

type FilterOperator = (typeof FILTER_OPERATORS)[number];

interface FilterOperatorMeta {
  description: string;
  displayLabel: string;
  label: string;
  proto: RowPredicate_Operator;
  valueCount: 0 | 1 | 2 | "list";
}

const FILTER_OPERATOR_META: Record<FilterOperator, FilterOperatorMeta> = {
  between: {
    description: "Keeps rows inside an inclusive range.",
    displayLabel: "Is between",
    label: "between",
    proto: RowPredicate_Operator.BETWEEN,
    valueCount: 2,
  },
  eq: {
    description: "Matches exactly.",
    displayLabel: "Equals",
    label: "=",
    proto: RowPredicate_Operator.EQUAL,
    valueCount: 1,
  },
  gt: {
    description: "Keeps rows greater than this value.",
    displayLabel: "Greater than",
    label: ">",
    proto: RowPredicate_Operator.GREATER_THAN,
    valueCount: 1,
  },
  gte: {
    description: "Keeps rows greater than or equal to this value.",
    displayLabel: "Greater than or equal",
    label: ">=",
    proto: RowPredicate_Operator.GREATER_THAN_OR_EQUAL,
    valueCount: 1,
  },
  ilike: {
    description: "Use % as a wildcard; ignores letter case.",
    displayLabel: "Contains text, ignoring case",
    label: "ILIKE",
    proto: RowPredicate_Operator.ILIKE,
    valueCount: 1,
  },
  imatch: {
    description: "Matches a POSIX regular expression; ignores letter case.",
    displayLabel: "Matches regular expression, ignoring case",
    label: "Regex (ignore case)",
    proto: RowPredicate_Operator.IMATCH,
    valueCount: 1,
  },
  in: {
    description: "Matches any value in a comma-separated list.",
    displayLabel: "Is one of",
    label: "in",
    proto: RowPredicate_Operator.IN,
    valueCount: "list",
  },
  isDistinct: {
    description: "Differs from this value, treating NULL as a value.",
    displayLabel: "Is distinct from",
    label: "is distinct from",
    proto: RowPredicate_Operator.IS_DISTINCT,
    valueCount: 1,
  },
  isFalse: {
    description: "Keeps rows where the boolean value is false.",
    displayLabel: "Is false",
    label: "is false",
    proto: RowPredicate_Operator.IS_FALSE,
    valueCount: 0,
  },
  isNotNull: {
    description: "Keeps rows where the column has a value.",
    displayLabel: "Has a value",
    label: "is not null",
    proto: RowPredicate_Operator.IS_NOT_NULL,
    valueCount: 0,
  },
  isNull: {
    description: "Keeps rows where the column is NULL.",
    displayLabel: "Is empty",
    label: "is null",
    proto: RowPredicate_Operator.IS_NULL,
    valueCount: 0,
  },
  isTrue: {
    description: "Keeps rows where the boolean value is true.",
    displayLabel: "Is true",
    label: "is true",
    proto: RowPredicate_Operator.IS_TRUE,
    valueCount: 0,
  },
  isUnknown: {
    description: "Keeps rows where the boolean value is NULL.",
    displayLabel: "Is unknown",
    label: "is unknown",
    proto: RowPredicate_Operator.IS_UNKNOWN,
    valueCount: 0,
  },
  jsonContains: {
    description: "Matches rows whose JSON contains this object or value.",
    displayLabel: "Contains JSON",
    label: "contains JSON",
    proto: RowPredicate_Operator.JSON_CONTAINS,
    valueCount: 1,
  },
  like: {
    description: "Use % as a wildcard.",
    displayLabel: "Contains text",
    label: "LIKE",
    proto: RowPredicate_Operator.LIKE,
    valueCount: 1,
  },
  match: {
    description: "Matches a POSIX regular expression.",
    displayLabel: "Matches regular expression",
    label: "Regex",
    proto: RowPredicate_Operator.MATCH,
    valueCount: 1,
  },
  lt: {
    description: "Keeps rows less than this value.",
    displayLabel: "Less than",
    label: "<",
    proto: RowPredicate_Operator.LESS_THAN,
    valueCount: 1,
  },
  lte: {
    description: "Keeps rows less than or equal to this value.",
    displayLabel: "Less than or equal",
    label: "<=",
    proto: RowPredicate_Operator.LESS_THAN_OR_EQUAL,
    valueCount: 1,
  },
  ne: {
    description: "Excludes exact matches.",
    displayLabel: "Does not equal",
    label: "!=",
    proto: RowPredicate_Operator.NOT_EQUAL,
    valueCount: 1,
  },
  notIn: {
    description: "Excludes values in a comma-separated list.",
    displayLabel: "Is not one of",
    label: "not in",
    proto: RowPredicate_Operator.NOT_IN,
    valueCount: "list",
  },
};

const OPERATOR_SET = new Set<string>(FILTER_OPERATORS);

function isFilterOperator(value: string): value is FilterOperator {
  return OPERATOR_SET.has(value);
}

export type { FilterOperator, FilterOperatorMeta };

export { FILTER_OPERATOR_META, FILTER_OPERATORS, isFilterOperator };
