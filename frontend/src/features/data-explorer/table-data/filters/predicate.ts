import { create } from "@bufbuild/protobuf";
import {
  type RowFilter,
  RowFilterGroup_Logic,
  RowFilterGroupSchema,
  RowFilterSchema,
  RowPredicateSchema,
  type TableValue,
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

function parseBooleanTableValue(value: string) {
  const lower = value.toLowerCase();

  if (lower !== "true" && lower !== "false") {
    return undefined;
  }

  return create(TableValueSchema, {
    kind: { case: "boolValue", value: lower === "true" },
  });
}

function parseFloatTableValue(rawValue: string, value: string) {
  if (!FLOAT_LITERAL_PATTERN.test(rawValue)) {
    return undefined;
  }

  const numberValue = Number(value);

  return Number.isFinite(numberValue)
    ? create(TableValueSchema, {
        kind: { case: "doubleValue", value: numberValue },
      })
    : undefined;
}

function parseIntegerTableValue(value: string) {
  return INTEGER_LITERAL_PATTERN.test(value)
    ? create(TableValueSchema, {
        kind: { case: "int64Value", value: BigInt(value) },
      })
    : undefined;
}

function buildRowFilter(
  rules: readonly TableFilterRule[],
  columns: readonly FilterColumnMeta[],
  logic: TableFilterLogic = DEFAULT_FILTER_LOGIC
) {
  const columnMap = new Map(
    columns.map((column) => [column.columnName, column])
  );

  const children = buildFilterChildren(rules, columnMap);

  if (children.length === 0) {
    return undefined;
  }

  const populatedGroups = groupFilterChildrenByPrecedence(children, logic);

  if (populatedGroups.length === 1) {
    return createFilterGroup(
      populatedGroups[0] ?? [],
      RowFilterGroup_Logic.AND
    );
  }

  return createFilterGroup(
    populatedGroups.map((value) => collapseAndFilterGroup(value)),
    RowFilterGroup_Logic.OR
  );
}

function buildFilterChildren(
  rules: readonly TableFilterRule[],
  columnMap: ReadonlyMap<string, FilterColumnMeta>
) {
  return rules.slice(0, MAX_FILTER_RULES).flatMap((rule) => {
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
}

function groupFilterChildrenByPrecedence(
  children: FilterChild[],
  fallbackLogic: TableFilterLogic
) {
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
}

function collapseAndFilterGroup(children: RowFilter[]) {
  const [onlyChild] = children;

  return children.length === 1 && onlyChild
    ? onlyChild
    : createFilterGroup(children, RowFilterGroup_Logic.AND);
}

function createFilterGroup(children: RowFilter[], logic: RowFilterGroup_Logic) {
  return create(RowFilterSchema, {
    node: {
      case: "group",
      value: create(RowFilterGroupSchema, { children, logic }),
    },
  });
}

function buildPredicate(rule: TableFilterRule, column: FilterColumnMeta) {
  const meta = FILTER_OPERATOR_META[rule.operator];

  if (!isOperatorAllowedForColumn(column, rule.operator)) {
    return undefined;
  }

  const values = buildValues(rule, column.dataType, meta.valueCount);

  if (!values) {
    return undefined;
  }

  return create(RowPredicateSchema, {
    column: rule.column,
    negated: rule.negated ?? false,
    operator: meta.proto,
    values,
  });
}

function buildRangeValues(rule: TableFilterRule, dataType: DataType) {
  const first = parseTableValue(rule.value, dataType, rule.operator);
  const second = parseTableValue(rule.value2 ?? "", dataType, rule.operator);

  return first !== undefined && second !== undefined
    ? [first, second]
    : undefined;
}

function buildListValues(rule: TableFilterRule, dataType: DataType) {
  const parts = rule.value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return undefined;
  }

  const values = parts.map((part) =>
    parseTableValue(part, dataType, rule.operator)
  );

  return values.every(
    (candidate): candidate is TableValue => candidate !== undefined
  )
    ? values
    : undefined;
}

function buildValues(
  rule: TableFilterRule,
  dataType: DataType,
  valueCount: FilterOperatorMeta["valueCount"]
) {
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
}

function isUuidLiteral(value: string) {
  const inner =
    value.startsWith("{") && value.endsWith("}") ? value.slice(1, -1) : value;

  return UUID_LITERAL_PATTERN.test(inner);
}

function parseJsonTableValue(value: string) {
  try {
    JSON.parse(value);
  } catch {
    return undefined;
  }

  return create(TableValueSchema, { kind: { case: "jsonValue", value } });
}

function parseTableValue(
  rawValue: string,
  dataType: DataType,
  operator: FilterOperator
) {
  const value = rawValue.trim();

  if (!value) {
    return undefined;
  }

  if (operator === "jsonContains" || dataType === DataType.JSON) {
    return parseJsonTableValue(value);
  }

  switch (dataType) {
    case DataType.BOOLEAN:
      return parseBooleanTableValue(value);

    case DataType.FLOAT:
      return parseFloatTableValue(rawValue, value);

    case DataType.INTEGER:
      return parseIntegerTableValue(value);

    case DataType.UUID:
      return isUuidLiteral(value)
        ? create(TableValueSchema, { kind: { case: "stringValue", value } })
        : undefined;

    case DataType.TIME:
    case DataType.DATE:
    case DataType.TIMESTAMP:
      return create(TableValueSchema, {
        kind: { case: "timestampValue", value },
      });
    case DataType.UNSPECIFIED:
    case DataType.STRING:
    case DataType.BINARY:
    case DataType.ARRAY:
    case DataType.GEOMETRY:
    case DataType.UNKNOWN:
    default:
      return create(TableValueSchema, { kind: { case: "stringValue", value } });
  }
}

export { buildPredicate, buildRowFilter };
