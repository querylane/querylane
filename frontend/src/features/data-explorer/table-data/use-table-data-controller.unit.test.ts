import { create } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { beforeEach, describe, expect, rs, test } from "@rstest/core";
import * as reactActual from "react" with { rstest: "importActual" };
import type { SortColumn } from "react-data-grid";
import {
  isInvalidPageTokenError,
  MAX_SORT_COLUMNS,
  pushPageToken,
  useTableDataController,
} from "@/features/data-explorer/table-data/use-table-data-controller";
import { isRecord } from "@/lib/value-guards";
import { BadRequestSchema } from "@/protogen/google/rpc/error_details_pb";
import {
  CellValueMode,
  RowCountMode,
  RowFilterSchema,
  RowOrder_Direction,
  RowPredicate_Operator,
  RowPredicateSchema,
  TableValueSchema,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const { setStateMocks, useStateMock } = rs.hoisted(
  (): {
    setStateMocks: ReturnType<typeof rs.fn<(value: unknown) => void>>[];
    useStateMock: ReturnType<
      typeof rs.fn<(initial: unknown) => readonly unknown[]>
    >;
  } => ({
    setStateMocks: [] as ReturnType<typeof rs.fn<(value: unknown) => void>>[],
    useStateMock: rs.fn(),
  })
);

interface PageTokenState {
  currentPageIndex: number;
  queryShapeKey: string;
  tokens: string[];
}

rs.mock("react", () => ({
  ...reactActual,
  useState: useStateMock,
}));

function arrangeUseState() {
  setStateMocks.length = 0;
  useStateMock.mockImplementation((initial: unknown) => {
    const value =
      typeof initial === "function"
        ? (Reflect.apply(initial, undefined, []) as unknown)
        : initial;
    const setter = rs.fn<(value: unknown) => void>();
    setStateMocks.push(setter);
    return [value, setter];
  });
}

function expectPageTokenUpdater(
  value: unknown
): asserts value is (prev: PageTokenState) => PageTokenState {
  if (typeof value !== "function") {
    throw new TypeError("expected page token updater");
  }
}

function buildTestFilter(column: string, value: string) {
  return create(RowFilterSchema, {
    node: {
      case: "predicate",
      value: create(RowPredicateSchema, {
        column,
        operator: RowPredicate_Operator.EQUAL,
        values: [
          create(TableValueSchema, {
            kind: { case: "stringValue", value },
          }),
        ],
      }),
    },
  });
}

describe("useTableDataController", () => {
  beforeEach(() => {
    useStateMock.mockReset();
    arrangeUseState();
  });

  test("builds read rows requests from sort and pagination state", () => {
    const sortColumns: SortColumn[] = [
      { columnKey: "created_at", direction: "DESC" },
      { columnKey: "id", direction: "ASC" },
    ];

    const controller = useTableDataController({
      name: "instances/i/databases/d/schemas/public/tables/events",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 50,
      sortColumns,
    });

    expect(controller.currentPageIndex).toBe(0);
    expect(controller.pageSize).toBe(50);
    expect(controller.request).toMatchObject({
      cellValueMode: CellValueMode.PREVIEW,
      name: "instances/i/databases/d/schemas/public/tables/events",
      pageSize: 50,
      pageToken: "",
      rowCountMode: RowCountMode.ESTIMATE,
    });
    expect(controller.request.orderBy).toMatchObject([
      { column: "created_at", direction: RowOrder_Direction.DESC },
      { column: "id", direction: RowOrder_Direction.ASC },
    ]);
  });

  test("projects selected columns and binds them to the pagination shape", () => {
    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      selectedColumns: ["id", "email"],
      sortColumns: [],
    });

    expect(controller.request.selectedColumns).toEqual(["id", "email"]);
    controller.setPageSize(50);
    expect(setStateMocks[0]).toHaveBeenCalledWith(
      expect.objectContaining({
        queryShapeKey: expect.stringContaining('["id","email"]') as unknown,
      })
    );
  });

  test("includes filters in requests and resets stale page tokens for filter shape changes", () => {
    const filter = buildTestFilter("email", "alice@example.com");
    const nextFilter = buildTestFilter("email", "bob@example.com");

    const controller = useTableDataController({
      filter,
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    expect(controller.currentPageIndex).toBe(0);
    expect(controller.request.pageToken).toBe("");
    expect(controller.request.filter).toBe(filter);

    controller.setPageSize(50);
    expect(setStateMocks[0]).toHaveBeenCalledWith(
      expect.objectContaining({
        currentPageIndex: 0,
        tokens: [""],
      })
    );
    const filteredState = setStateMocks[0]?.mock.calls[0]?.[0];
    if (
      !isRecord(filteredState) ||
      typeof filteredState["queryShapeKey"] !== "string"
    ) {
      throw new Error("Expected filtered query state");
    }
    const filteredShape = filteredState["queryShapeKey"];
    expect(filteredShape).not.toBe("table-a\u0000\u0000\u000025");

    const staleSetter = rs.fn();
    useStateMock.mockReset();
    setStateMocks.length = 0;
    useStateMock.mockImplementationOnce(() => [
      {
        currentPageIndex: 2,
        queryShapeKey: filteredShape,
        tokens: ["", "page-2", "page-3"],
      },
      staleSetter,
    ]);

    const changedController = useTableDataController({
      filter: nextFilter,
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    expect(changedController.currentPageIndex).toBe(0);
    expect(changedController.request.pageToken).toBe("");
    expect(changedController.request.filter).toBe(nextFilter);
    expect(staleSetter).toHaveBeenCalledWith(
      expect.objectContaining({
        currentPageIndex: 0,
        tokens: [""],
      })
    );
  });

  test("clamps multi-sort changes and resets page tokens", () => {
    const onSortColumnsChange = rs.fn();
    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange,
      pageSize: 25,
      sortColumns: [],
    });
    const nextSorts = Array.from(
      { length: MAX_SORT_COLUMNS + 2 },
      (_, index) => ({
        columnKey: `col_${index}`,
        direction: "ASC" as const,
      })
    );

    controller.setSortColumns(nextSorts);

    expect(onSortColumnsChange).toHaveBeenCalledWith(
      nextSorts.slice(-MAX_SORT_COLUMNS)
    );
    expect(setStateMocks[0]).toHaveBeenCalledWith({
      currentPageIndex: 0,
      queryShapeKey:
        "table-a\u0000col_2:ASC,col_3:ASC,col_4:ASC,col_5:ASC,col_6:ASC,col_7:ASC,col_8:ASC,col_9:ASC\u0000\u000025",
      tokens: [""],
    });
  });

  test("ignores empty next-page tokens and resets tokens on page size changes", () => {
    const onPageSizeChange = rs.fn();
    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange,
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    controller.goNext("");
    controller.setPageSize(100);

    expect(setStateMocks[0]).toHaveBeenCalledTimes(1);
    expect(onPageSizeChange).toHaveBeenCalledWith(100);
  });

  test("pushes next tokens and ignores goPrev at page zero", () => {
    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    controller.goNext("page-2");
    controller.goPrev();

    const [pageTokenSetter] = setStateMocks;
    if (!pageTokenSetter) {
      throw new Error("expected page token setter");
    }
    expect(pageTokenSetter).toHaveBeenCalledTimes(1);
    const pushUpdater = pageTokenSetter.mock.calls[0]?.[0];
    expectPageTokenUpdater(pushUpdater);
    expect(
      pushUpdater({
        currentPageIndex: 0,
        queryShapeKey: "table-a\u0000\u0000\u000025",
        tokens: [""],
      })
    ).toEqual({
      currentPageIndex: 1,
      queryShapeKey: "table-a\u0000\u0000\u000025",
      tokens: ["", "page-2"],
    });
  });

  test("moves back one page and ignores duplicate goPrev callbacks from the same render", () => {
    const pageTokenSetter = rs.fn<(value: unknown) => void>();
    const shapeKey = "table-a\u0000\u0000\u000025";
    const pageThreeState: PageTokenState = {
      currentPageIndex: 2,
      queryShapeKey: shapeKey,
      tokens: ["", "page-2", "page-3"],
    };
    useStateMock.mockReset();
    useStateMock.mockImplementationOnce(() => [
      pageThreeState,
      pageTokenSetter,
    ]);

    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    controller.goPrev();
    const prevUpdater = pageTokenSetter.mock.calls[0]?.[0];
    expectPageTokenUpdater(prevUpdater);

    const pageTwoState = prevUpdater(pageThreeState);
    expect(pageTwoState).toEqual({
      currentPageIndex: 1,
      queryShapeKey: shapeKey,
      tokens: ["", "page-2", "page-3"],
    });
    expect(prevUpdater(pageTwoState)).toBe(pageTwoState);
  });

  test("ignores stale goNext updates after pagination resets to a newer query shape", () => {
    const pageTokenSetter = rs.fn<(value: unknown) => void>();
    const oldShape = "table-a\u0000\u0000\u000025";
    const newShape = "table-a\u0000\u0000\u000050";
    useStateMock.mockReset();
    useStateMock.mockImplementationOnce(() => [
      {
        currentPageIndex: 1,
        queryShapeKey: oldShape,
        tokens: ["", "page-2"],
      },
      pageTokenSetter,
    ]);

    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    controller.goNext("page-3");
    const pushUpdater = pageTokenSetter.mock.calls[0]?.[0];
    expectPageTokenUpdater(pushUpdater);

    const resetForNewShape: PageTokenState = {
      currentPageIndex: 0,
      queryShapeKey: newShape,
      tokens: [""],
    };
    expect(pushUpdater(resetForNewShape)).toBe(resetForNewShape);
  });

  test("resets pagination cleanly and stays referentially stable when already on page one", () => {
    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    controller.resetPagination();

    const [pageTokenSetter] = setStateMocks;
    if (!pageTokenSetter) {
      throw new Error("expected page token setter");
    }
    const resetUpdater = pageTokenSetter.mock.calls[0]?.[0];
    expectPageTokenUpdater(resetUpdater);

    const pagedState: PageTokenState = {
      currentPageIndex: 2,
      queryShapeKey: "table-a\u0000\u0000\u000025",
      tokens: ["", "page-2", "page-3"],
    };
    const resetState = resetUpdater(pagedState);
    expect(resetState).toEqual({
      currentPageIndex: 0,
      queryShapeKey: "table-a\u0000\u0000\u000025",
      tokens: [""],
    });
    expect(resetUpdater(resetState)).toBe(resetState);
  });

  test("advances the page while reusing the existing next token", () => {
    const controller = useTableDataController({
      name: "table-a",
      onPageSizeChange: rs.fn(),
      onSortColumnsChange: rs.fn(),
      pageSize: 25,
      sortColumns: [],
    });

    controller.goNext("page-2");

    const [pageTokenSetter] = setStateMocks;
    if (!pageTokenSetter) {
      throw new Error("expected page token setter");
    }
    const pushUpdater = pageTokenSetter.mock.calls[0]?.[0];
    expectPageTokenUpdater(pushUpdater);
    const previous = {
      currentPageIndex: 0,
      queryShapeKey: "table-a\u0000\u0000\u000025",
      tokens: ["", "page-2"],
    };

    const next = pushUpdater(previous);
    expect(next.currentPageIndex).toBe(1);
    expect(next.tokens).toBe(previous.tokens);
    expect(pushUpdater(next)).toBe(next);
  });
});

describe("table-data pagination helpers", () => {
  test("truncates obsolete forward tokens when the continuation changes", () => {
    const tokens = ["", "T2", "T3"];
    expect(pushPageToken(tokens, 0, "new-T2")).toEqual(["", "new-T2"]);
    expect(pushPageToken(tokens, 1, "new-T3")).toEqual(["", "T2", "new-T3"]);
    expect(pushPageToken(tokens, 0, "T2")).toBe(tokens);
    expect(tokens).toEqual(["", "T2", "T3"]);
  });

  test("identifies invalid page_token Connect errors accurately", () => {
    const buildViolationError = (code: Code, field: string) =>
      new ConnectError("invalid field", code, undefined, [
        {
          desc: BadRequestSchema,
          value: create(BadRequestSchema, {
            fieldViolations: [{ description: "invalid page token", field }],
          }),
        },
      ]);

    expect(
      isInvalidPageTokenError(
        buildViolationError(Code.InvalidArgument, "page_token")
      )
    ).toBe(true);
    expect(
      isInvalidPageTokenError(
        buildViolationError(Code.InvalidArgument, "pageToken")
      )
    ).toBe(true);
    expect(
      isInvalidPageTokenError(
        buildViolationError(Code.InvalidArgument, "filter")
      )
    ).toBe(false);
    expect(
      isInvalidPageTokenError(
        buildViolationError(Code.Unavailable, "page_token")
      )
    ).toBe(false);
    expect(isInvalidPageTokenError(new Error("page_token"))).toBe(false);
    expect(isInvalidPageTokenError(null)).toBe(false);
  });
});
