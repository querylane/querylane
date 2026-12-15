import { create } from "@bufbuild/protobuf";
import type {
  RowFilter,
  TableValue,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  RowFilterGroup_Logic,
  RowFilterGroupSchema,
  RowFilterSchema,
  RowPredicateSchema,
  TableValueSchema,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { FilterColumnMeta } from "./column-operators";
import { isOperatorAllowedForColumn } from "./column-operators";
import type { TableFilterRule } from "./filter-state";
import { MAX_FILTER_RULES } from "./filter-state";
import type { TableFilterLogic } from "./logic";
import { DEFAULT_FILTER_LOGIC } from "./logic";
import type { FilterOperator, FilterOperatorMeta } from "./operators";
import { FILTER_OPERATOR_META } from "./operators";

const FLOAT_LITERAL_PATTERN = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;

const INTEGER_LITERAL_PATTERN = /^-?\d+$/u;

const UUID_LITERAL_PATTERN = /^(?:[0-9a-f]{4}-?){7}[0-9a-f]{4}$/iu;

interface FilterChild {
  filter: RowFilter;
  logic?: TableFilterLogic | undefined;
}

const parseBooleanTableValue = (value: string) => {
  const lower = value.toLowerCase();

  return lower !== "true" && lower !== "false"
    ? undefined
    : create(TableValueSchema, {
        kind: { case: "boolValue", value: lower === "true" },
      });
};

const parseFloatTableValue = (rawValue: string, value: string) => {
  const numberValue = Number(value);

  return FLOAT_LITERAL_PATTERN.test(rawValue) && Number.isFinite(numberValue)
    ? create(TableValueSchema, {
        kind: { case: "doubleValue", value: numberValue },
      })
    : undefined;
};

const parseIntegerTableValue = (value: string) =>
  INTEGER_LITERAL_PATTERN.test(value)
    ? create(TableValueSchema, {
        kind: { case: "int64Value", value: BigInt(value) },
      })
    : undefined;

const buildRowFilter = (
  rules: readonly TableFilterRule[],
  columns: readonly FilterColumnMeta[],
  logic: TableFilterLogic = DEFAULT_FILTER_LOGIC
) => {
  const columnMap = new Map(
    columns.map((column) => [column.columnName, column])
  );

  const children = buildFilterChildren(rules, columnMap);

  const populatedGroups = groupFilterChildrenByPrecedence(children, logic);

  if (populatedGroups.length === 1) {
    return createFilterGroup(
      populatedGroups[0] ?? [],
      RowFilterGroup_Logic.AND
    );
  }

  return populatedGroups.length > 0
    ? createFilterGroup(
        populatedGroups.map((group) => collapseAndFilterGroup(group)),
        RowFilterGroup_Logic.OR
      )
    : undefined;
};

const buildFilterChildren = (
  rules: readonly TableFilterRule[],
  columnMap: ReadonlyMap<string, FilterColumnMeta>
) =>
  rules.slice(0, MAX_FILTER_RULES).flatMap((rule) => {
    const column = columnMap.get(rule.column);
    const predicate = column ? buildPredicate(rule, column) : undefined;

    if (!predicate) {
      return [];
    }

    return [
      {
        filter: create(RowFilterSchema, {
          node: { case: "predicate", value: predicate },
        }),
        logic: rule.logic,
      },
    ];
  });

const groupFilterChildrenByPrecedence = (
  children: FilterChild[],
  fallbackLogic: TableFilterLogic
) => {
  const andGroups: RowFilter[][] = [[]];

  for (const child of children) {
    const currentGroup = andGroups.at(-1);

    if (
      currentGroup &&
      currentGroup.length > 0 &&
      (child.logic ?? fallbackLogic) === "or"
    ) {
      andGroups.push([child.filter]);
    } else {
      currentGroup?.push(child.filter);
    }
  }

  return andGroups.filter((group) => group.length > 0);
};

const collapseAndFilterGroup = (children: RowFilter[]) => {
  const [onlyChild] = children;

  return children.length === 1 && onlyChild
    ? onlyChild
    : createFilterGroup(children, RowFilterGroup_Logic.AND);
};

const createFilterGroup = (
  children: RowFilter[],
  logic: RowFilterGroup_Logic
) =>
  create(RowFilterSchema, {
    node: {
      case: "group",
      value: create(RowFilterGroupSchema, { children, logic }),
    },
  });

const buildPredicate = (rule: TableFilterRule, column: FilterColumnMeta) => {
  const meta = FILTER_OPERATOR_META[rule.operator];

  const values = isOperatorAllowedForColumn(column, rule.operator)
    ? buildValues(rule, column.dataType, meta.valueCount)
    : undefined;

  return values
    ? create(RowPredicateSchema, {
        column: rule.column,
        negated: rule.negated ?? false,
        operator: meta.proto,
        values,
      })
    : undefined;
};

const buildRangeValues = (rule: TableFilterRule, dataType: DataType) => {
  const first = parseTableValue(rule.value, dataType, rule.operator);
  const second = parseTableValue(rule.value2 ?? "", dataType, rule.operator);

  return first !== undefined && second !== undefined
    ? [first, second]
    : undefined;
};

const buildListValues = (rule: TableFilterRule, dataType: DataType) => {
  const parts = rule.value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  const values = parts.map((part) =>
    parseTableValue(part, dataType, rule.operator)
  );

  return values.length > 0 &&
    values.every(
      (candidate): candidate is TableValue => candidate !== undefined
    )
    ? values
    : undefined;
};

const buildValues = (
  rule: TableFilterRule,
  dataType: DataType,
  valueCount: FilterOperatorMeta["valueCount"]
) => {
  if (valueCount === 0) {
    return [] satisfies TableValue[] | undefined;
  }

  if (valueCount === 2) {
    return buildRangeValues(rule, dataType);
  }

  if (valueCount === "list") {
    return buildListValues(rule, dataType);
  }

  const value = parseTableValue(rule.value, dataType, rule.operator);

  return value ? [value] : undefined;
};

const isUuidLiteral = (value: string) => {
  const inner =
    value.startsWith("{") && value.endsWith("}") ? value.slice(1, -1) : value;

  return UUID_LITERAL_PATTERN.test(inner);
};

const isJsonLiteral = (value: string) => {
  try {
    JSON.parse(value);

    return true;
  } catch {
    return false;
  }
};

const parseJsonTableValue = (value: string) =>
  isJsonLiteral(value)
    ? create(TableValueSchema, { kind: { case: "jsonValue", value } })
    : undefined;

const parseNonEmptyTableValue = ({
  rawValue,
  value,
  dataType,
  operator,
}: {
  rawValue: string;
  value: string;
  dataType: DataType;
  operator: FilterOperator;
}) => {
  if (operator === "jsonContains" || dataType === DataType.JSON) {
    return parseJsonTableValue(value);
  }

  switch (dataType) {
    case DataType.BOOLEAN: {
      return parseBooleanTableValue(value);
    }

    case DataType.FLOAT: {
      return parseFloatTableValue(rawValue, value);
    }

    case DataType.INTEGER: {
      return parseIntegerTableValue(value);
    }

    case DataType.UUID: {
      return isUuidLiteral(value)
        ? create(TableValueSchema, { kind: { case: "stringValue", value } })
        : undefined;
    }

    case DataType.TIME:
    case DataType.DATE:
    case DataType.TIMESTAMP: {
      return create(TableValueSchema, {
        kind: { case: "timestampValue", value },
      });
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

  return create(TableValueSchema, { kind: { case: "stringValue", value } });
};

const parseTableValue = (
  rawValue: string,
  dataType: DataType,
  operator: FilterOperator
) => {
  const value = rawValue.trim();

  return value
    ? parseNonEmptyTableValue({ rawValue, value, dataType, operator })
    : undefined;
};

export { buildPredicate, buildRowFilter };
