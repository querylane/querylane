import { describe, expect, test } from "@rstest/core";
import { getOperatorsForColumn } from "@/features/data-explorer/table-data/filters/column-operators";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import { filterRulesForColumnNames } from "@/features/data-explorer/table-data/filters/filter-state";
import { buildRowFilter } from "@/features/data-explorer/table-data/filters/predicate";
import {
  parseTableFilterSearch,
  serializeTableFilterSearch,
} from "@/features/data-explorer/table-data/filters/search";
import { getInvalidFilterRules } from "@/features/data-explorer/table-data/filters/validation";
import {
  RowFilterGroup_Logic,
  RowPredicate_Operator,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";

const columns = [
  { columnName: "id", dataType: DataType.INTEGER },
  { columnName: "email", dataType: DataType.STRING },
  { columnName: "status", dataType: DataType.STRING },
  { columnName: "weight_kg", dataType: DataType.INTEGER },
  { columnName: "external_id", dataType: DataType.STRING },
  { columnName: "active", dataType: DataType.BOOLEAN },
  { columnName: "rating", dataType: DataType.FLOAT },
  { columnName: "payload", dataType: DataType.JSON },
  { columnName: "metadata", dataType: DataType.JSON },
  { columnName: "total_cents", dataType: DataType.INTEGER },
  { columnName: "created_at", dataType: DataType.TIMESTAMP },
  { columnName: "deleted_at", dataType: DataType.TIMESTAMP },
];

describe("table filter search params", () => {
  test("round-trips advanced operators and predicate negation", () => {
    const rules: TableFilterRule[] = [
      {
        column: "email",
        id: "regex",
        negated: true,
        operator: "imatch",
        value: "@example\\.com$",
      },
      {
        column: "active",
        id: "unknown",
        operator: "isUnknown",
        value: "",
      },
    ];

    const serialized = serializeTableFilterSearch({ logic: "and", rules });

    expect(serialized).toContain('"n":true');
    expect(parseTableFilterSearch(serialized)).toEqual({ logic: "and", rules });
  });

  test("round-trips per-rule match logic", () => {
    const rules: TableFilterRule[] = [
      { column: "email", id: "a", operator: "eq", value: "alice" },
      {
        column: "status",
        id: "b",
        logic: "or",
        operator: "eq",
        value: "pending",
      },
      {
        column: "active",
        id: "c",
        logic: "and",
        operator: "eq",
        value: "true",
      },
    ];

    const serialized = serializeTableFilterSearch({ logic: "and", rules });

    expect(parseTableFilterSearch(serialized)).toEqual({ logic: "and", rules });
  });

  test("keeps the legacy state parser empty for malformed URL payloads", () => {
    expect(parseTableFilterSearch("not-json")).toEqual({
      logic: "and",
      rules: [],
    });

    expect(
      parseTableFilterSearch(
        JSON.stringify({ l: "and", r: [{ c: "email", o: "wat" }] })
      )
    ).toEqual({ logic: "and", rules: [] });
  });

  test("filters rules against live table columns", () => {
    expect(
      filterRulesForColumnNames(
        [
          { column: "email", id: "a", operator: "eq", value: "x" },
          { column: "missing", id: "b", operator: "eq", value: "x" },
        ],
        ["email"]
      )
    ).toEqual([{ column: "email", id: "a", operator: "eq", value: "x" }]);
  });
});

describe("buildRowFilter", () => {
  test("uses SQL precedence when rules mix OR and AND", () => {
    const filter = buildRowFilter(
      [
        { column: "email", id: "a", operator: "eq", value: "alice" },
        {
          column: "status",
          id: "b",
          logic: "or",
          operator: "eq",
          value: "pending",
        },
        {
          column: "active",
          id: "c",
          logic: "and",
          operator: "eq",
          value: "true",
        },
      ],
      columns
    );

    if (filter?.node.case !== "group") {
      throw new Error("expected OR filter group");
    }

    expect(filter.node.value.logic).toBe(RowFilterGroup_Logic.OR);
    expect(filter.node.value.children).toHaveLength(2);

    expect(filter.node.value.children[0]?.node.value).toMatchObject({
      column: "email",
    });

    const [, andGroup] = filter.node.value.children;

    if (andGroup?.node.case !== "group") {
      throw new Error("expected nested AND filter group");
    }

    expect(andGroup.node.value.logic).toBe(RowFilterGroup_Logic.AND);
    expect(andGroup.node.value.children).toHaveLength(2);

    expect(andGroup.node.value.children[0]?.node.value).toMatchObject({
      column: "status",
    });

    expect(andGroup.node.value.children[1]?.node.value).toMatchObject({
      column: "active",
    });
  });

  test("supports null, in, between, and json contains value shapes", () => {
    const filter = buildRowFilter(
      [
        { column: "email", id: "a", operator: "isNull", value: "" },
        { column: "id", id: "b", operator: "in", value: "1, 2" },
        { column: "id", id: "c", operator: "between", value: "3", value2: "9" },
        {
          column: "payload",
          id: "d",
          operator: "jsonContains",
          value: '{"role":"admin"}',
        },
      ],
      columns
    );

    if (filter?.node.case !== "group") {
      throw new Error("expected group filter");
    }

    const predicates = filter.node.value.children.map(
      (child) => child.node.value
    );

    expect(predicates?.[0]).toMatchObject({
      operator: RowPredicate_Operator.IS_NULL,
      values: [],
    });

    expect(predicates?.[1]).toMatchObject({
      operator: RowPredicate_Operator.IN,
      values: [
        { kind: { case: "int64Value", value: 1n } },
        { kind: { case: "int64Value", value: 2n } },
      ],
    });

    expect(predicates?.[2]).toMatchObject({
      operator: RowPredicate_Operator.BETWEEN,
      values: [
        { kind: { case: "int64Value", value: 3n } },
        { kind: { case: "int64Value", value: 9n } },
      ],
    });

    expect(predicates?.[3]).toMatchObject({
      operator: RowPredicate_Operator.JSON_CONTAINS,
      values: [{ kind: { case: "jsonValue", value: '{"role":"admin"}' } }],
    });
  });

  test("models a real customer cleanup filter", () => {
    const filter = buildRowFilter(
      [
        {
          column: "status",
          id: "status",
          operator: "in",
          value: "trial, overdue",
        },
        {
          column: "deleted_at",
          id: "not-deleted",
          operator: "isNull",
          value: "",
        },
        {
          column: "metadata",
          id: "enterprise-tier",
          operator: "jsonContains",
          value: '{"tier":"enterprise"}',
        },
        {
          column: "created_at",
          id: "created-window",
          operator: "between",
          value: "2026-05-01",
          value2: "2026-05-31",
        },
      ],
      columns
    );

    if (filter?.node.case !== "group") {
      throw new Error("expected group filter");
    }

    expect(filter.node.value.logic).toBe(RowFilterGroup_Logic.AND);
    expect(filter.node.value.children).toHaveLength(4);

    expect(filter.node.value.children[0]?.node.value).toMatchObject({
      column: "status",
      operator: RowPredicate_Operator.IN,
      values: [
        { kind: { case: "stringValue", value: "trial" } },
        { kind: { case: "stringValue", value: "overdue" } },
      ],
    });

    expect(filter.node.value.children[1]?.node.value).toMatchObject({
      column: "deleted_at",
      operator: RowPredicate_Operator.IS_NULL,
      values: [],
    });

    expect(filter.node.value.children[2]?.node.value).toMatchObject({
      column: "metadata",
      operator: RowPredicate_Operator.JSON_CONTAINS,
      values: [{ kind: { case: "jsonValue", value: '{"tier":"enterprise"}' } }],
    });

    expect(filter.node.value.children[3]?.node.value).toMatchObject({
      column: "created_at",
      operator: RowPredicate_Operator.BETWEEN,
      values: [
        { kind: { case: "timestampValue", value: "2026-05-01" } },
        { kind: { case: "timestampValue", value: "2026-05-31" } },
      ],
    });
  });

  test("preserves both exponent cases in floating-point filter bounds", () => {
    const filter = buildRowFilter(
      [
        {
          column: "rating",
          id: "range",
          operator: "between",
          value: "1e-3",
          value2: "2E+2",
        },
      ],
      columns
    );

    if (filter?.node.case !== "group") {
      throw new Error("expected group filter");
    }

    expect(filter.node.value.children[0]?.node.value).toMatchObject({
      column: "rating",
      operator: RowPredicate_Operator.BETWEEN,
      values: [
        { kind: { case: "doubleValue", value: 0.001 } },
        { kind: { case: "doubleValue", value: 200 } },
      ],
    });
  });

  test("omits incomplete or invalid predicates", () => {
    expect(
      buildRowFilter(
        [
          { column: "id", id: "a", operator: "eq", value: "not-an-int" },
          {
            column: "rating",
            id: "invalid-exponent",
            operator: "eq",
            value: "1E+",
          },
          { column: "email", id: "b", operator: "eq", value: "" },
        ],
        columns
      )
    ).toBeUndefined();
  });

  test("reports invalid values before applying filters", () => {
    expect(
      getInvalidFilterRules(
        [{ column: "active", id: "a", operator: "eq", value: "maybe" }],
        columns
      )
    ).toEqual([{ id: "a", message: "active expects true or false." }]);
  });

  test("treats a partially filled between rule as incomplete", () => {
    expect(
      getInvalidFilterRules(
        [
          {
            column: "id",
            id: "half-between",
            operator: "between",
            value: "1",
            value2: "",
          },
        ],
        columns
      )
    ).toEqual([]);
  });

  test("reports operators incompatible with column type", () => {
    expect(
      getInvalidFilterRules(
        [
          {
            column: "email",
            id: "json-on-text",
            operator: "jsonContains",
            value: "{}",
          },
        ],
        columns
      )
    ).toEqual([
      {
        id: "json-on-text",
        message: "contains JSON cannot be used with email.",
      },
    ]);
  });
});

describe("advanced RowFilter operators", () => {
  test("offers null-safe inequality only for equality-comparable JSON", () => {
    expect(
      getOperatorsForColumn({
        columnName: "legacy_payload",
        dataType: DataType.JSON,
        rawType: "json",
      })
    ).not.toContain("isDistinct");

    expect(
      getOperatorsForColumn({
        columnName: "payload",
        dataType: DataType.JSON,
        rawType: "jsonb",
      })
    ).toContain("isDistinct");

    expect(
      getOperatorsForColumn({
        columnName: "legacy_payloads",
        dataType: DataType.ARRAY,
        rawType: "json[]",
      })
    ).not.toContain("isDistinct");

    expect(
      getOperatorsForColumn({
        columnName: "payloads",
        dataType: DataType.ARRAY,
        rawType: "jsonb[]",
      })
    ).toContain("isDistinct");
  });
});
