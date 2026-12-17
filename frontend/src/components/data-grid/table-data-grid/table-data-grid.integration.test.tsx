import { create } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  rs,
  test,
} from "@rstest/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  type ClipboardEvent as ReactClipboardEvent,
  type ReactNode,
  StrictMode,
  useState,
} from "react";
import type { DefaultColumnOptions, Renderers } from "react-data-grid";
import {
  EXPAND_COLUMN_KEY,
  type GridRow,
  ROW_KEY_FIELD,
} from "@/components/data-grid/table-data-grid/grid-row-model";
import { TableDataGrid } from "@/components/data-grid/table-data-grid/table-data-grid";
import { useRefreshSettingsStore } from "@/features/user-settings/refresh-settings";
import { useTableColumnLayoutSettingsStore } from "@/features/user-settings/table-column-layout-settings";
import type { useReadRowsQuery } from "@/hooks/api/table-data";
import { ColumnSelectionContext } from "@/lib/list-columns";
import { BadRequestSchema } from "@/protogen/google/rpc/error_details_pb";
import {
  type ReadRowsResponse,
  ReadRowsResponseSchema,
  RowCount_Status,
  RowCountSchema,
  RowOrder_Direction,
  RowPredicate_Operator,
  TableCellSchema,
  TableResultColumnSchema,
  TableResultRowSchema,
  TableResultSetSchema,
  TableValueSchema,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  ColumnSchema,
  DataType,
  ListTableColumnsResponseSchema,
} from "@/protogen/querylane/console/v1alpha1/table_pb";
import type { writeClipboardDeferred } from "./grid-clipboard";

function clipboardEvent(
  currentTarget: HTMLElement
): ReactClipboardEvent<HTMLElement> {
  const clipboardData = new DataTransfer();
  const nativeEvent = new ClipboardEvent("copy", { clipboardData });
  let propagationStopped = false;
  return {
    clipboardData,
    currentTarget,
    target: currentTarget,
    nativeEvent,
    bubbles: nativeEvent.bubbles,
    cancelable: nativeEvent.cancelable,
    defaultPrevented: nativeEvent.defaultPrevented,
    eventPhase: nativeEvent.eventPhase,
    isTrusted: nativeEvent.isTrusted,
    timeStamp: nativeEvent.timeStamp,
    type: nativeEvent.type,
    preventDefault: () => {
      nativeEvent.preventDefault();
    },
    stopPropagation: () => {
      propagationStopped = true;
      nativeEvent.stopPropagation();
    },
    isDefaultPrevented: () => nativeEvent.defaultPrevented,
    isPropagationStopped: () => propagationStopped,
    persist: () => undefined,
  };
}

const restoreRealTimers = rs.useRealTimers;

const RETRY_BUTTON_RE = /retry/iu;

const tableApi = rs.hoisted(() => ({
  useListTableColumnsQuery: rs.fn<(input: { parent?: string }) => unknown>(),
}));

const tableDataApi = rs.hoisted(() => ({
  useReadCellValueMutation: rs.fn(),
  useReadRowsQuery:
    rs.fn<(...args: Parameters<typeof useReadRowsQuery>) => unknown>(),
  useReadRowsQueryActions: rs.fn(() => ({
    fetch: rs.fn(() => Promise.resolve()),
    getState: rs.fn(() => ({ fetchStatus: "idle", status: "success" })),
    prefetch: rs.fn(),
  })),
}));

const downloadBlobMock = rs.hoisted(() => rs.fn());
const toastMock = rs.hoisted(() => ({
  dismiss: rs.fn(),
  error: rs.fn(),
  loading: rs.fn(() => "toast-id"),
  success: rs.fn(),
  warning: rs.fn(),
}));

interface MockGridColumn {
  draggable?: boolean;
  frozen?: boolean;
  idx?: number;
  key: string;
  renderCell?: (args: { row: GridRow; rowIdx: number }) => ReactNode;
  renderHeaderCell?: () => ReactNode;
}

interface MockGridProps {
  columns?: MockGridColumn[];
  defaultColumnOptions?: DefaultColumnOptions<GridRow, unknown>;
  onCellContextMenu?: (
    args: { column: MockGridColumn; row: GridRow; rowIdx: number },
    event: {
      clientX: number;
      clientY: number;
      currentTarget: HTMLDivElement;
      preventDefault: () => void;
      preventGridDefault: () => void;
    }
  ) => void;
  onCellCopy?: (
    args: { column: MockGridColumn; row: GridRow },
    event: ReactClipboardEvent<HTMLElement>
  ) => void;
  onCellKeyDown?: (
    args: {
      column: MockGridColumn;
      mode: "ACTIVE";
      row: GridRow;
      rowIdx: number;
      setActivePosition: (
        position: { idx: number; rowIdx: number },
        options?: { shouldFocus?: boolean }
      ) => void;
    },
    event: {
      altKey: boolean;
      ctrlKey: boolean;
      currentTarget?: HTMLDivElement;
      key: string;
      metaKey: boolean;
      preventDefault: () => void;
      preventGridDefault: () => void;
      shiftKey: boolean;
    }
  ) => void;
  onCellMouseDown?: (
    args: { column: MockGridColumn; row: GridRow; rowIdx: number },
    event: {
      button: number;
      ctrlKey: boolean;
      metaKey: boolean;
      preventDefault: () => void;
      preventGridDefault: () => void;
      shiftKey: boolean;
    }
  ) => void;
  onColumnsReorder?: (sourceColumnKey: string, targetColumnKey: string) => void;
  onSelectedRowsChange?: (selectedRows: Set<string>) => void;
  renderers?: Renderers<GridRow, unknown>;
  rowKeyGetter?: (row: GridRow) => string;
  rows?: GridRow[];
  selectedRows?: ReadonlySet<string>;
}

const reactDataGrid = rs.hoisted(() => ({
  dataGrid: rs.fn((props: MockGridProps) => (
    <div data-testid="data-grid">
      <div data-testid="data-grid-headers">
        {props.columns?.map((column) => (
          <div data-testid={`grid-header-${column.key}`} key={column.key}>
            {column.renderHeaderCell?.()}
          </div>
        ))}
      </div>
      {props.rows?.map((row, rowIndex) => (
        <div key={row[ROW_KEY_FIELD]}>
          {props.columns?.map((column) => (
            <div data-testid={`grid-cell-${column.key}`} key={column.key}>
              {column.renderCell?.({ row, rowIdx: rowIndex })}
            </div>
          ))}
        </div>
      ))}
    </div>
  )),
}));

// The mocked DataGrid renders plain divs, so context-menu tests invoke the
// grid's onCellContextMenu prop directly instead of dispatching a DOM event.
function openCellContextMenu(
  columnKey: string,
  rowIdx: number,
  currentTarget = document.createElement("div")
) {
  const gridProps = reactDataGrid.dataGrid.mock.lastCall?.[0];
  const row = gridProps?.rows?.[rowIdx];
  if (!(gridProps?.onCellContextMenu && row)) {
    throw new Error("Expected the data grid mock to receive rows");
  }
  act(() => {
    gridProps.onCellContextMenu?.(
      { column: { key: columnKey }, row, rowIdx },
      {
        clientX: 40,
        clientY: 40,
        currentTarget,
        preventDefault: () => undefined,
        preventGridDefault: () => undefined,
      }
    );
  });
}

rs.mock("react-data-grid", () => ({
  DataGrid: reactDataGrid.dataGrid,
  SelectColumn: { columnName: "", key: "__select" },
  SELECT_COLUMN_KEY: "__select",
}));

rs.mock("@/hooks/api/table", () => ({
  useListTableColumnsQuery: tableApi.useListTableColumnsQuery,
}));

rs.mock("@/hooks/api/table-data", () => ({
  useReadCellValueMutation: tableDataApi.useReadCellValueMutation,
  useReadRowsQuery: tableDataApi.useReadRowsQuery,
  useReadRowsQueryActions: tableDataApi.useReadRowsQueryActions,
}));

rs.mock("@/lib/download-blob", () => ({
  downloadBlob: downloadBlobMock,
}));

rs.mock("@ui-sdk/react/toast", () => ({ toast: toastMock }));

const writeClipboardMock = rs.hoisted(() => rs.fn());
const writeClipboardDeferredMock = rs.hoisted(() =>
  rs.fn<typeof writeClipboardDeferred>()
);

rs.mock("@/components/data-grid/table-data-grid/grid-clipboard", () => ({
  writeClipboard: writeClipboardMock,
  writeClipboardDeferred: writeClipboardDeferredMock,
}));

function seedRowsQuery(
  rows:
    | number
    | readonly {
        rowKey: string;
        value: string;
      }[] = 1,
  overrides: {
    dataUpdatedAt?: number;
    isFetching?: boolean;
    isPlaceholderData?: boolean;
    refetch?: () => Promise<unknown>;
  } = {}
) {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, { columns: [] }),
    error: null,
    isError: false,
  });
  tableDataApi.useReadRowsQuery.mockReturnValue({
    data: create(ReadRowsResponseSchema, {
      resultSet: create(TableResultSetSchema, {
        columns: [
          create(TableResultColumnSchema, {
            columnName: "email",
            dataType: DataType.STRING,
            rawType: "text",
          }),
        ],
        rows: (typeof rows === "number"
          ? Array.from({ length: rows }, (_, index) => ({
              rowKey: `row-${index}`,
              value: `user-${index}`,
            }))
          : rows
        ).map((row) =>
          create(TableResultRowSchema, {
            rowKey: row.rowKey,
            values: [
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: row.value },
                }),
              }),
            ],
          })
        ),
      }),
    }),
    dataUpdatedAt: overrides.dataUpdatedAt ?? 0,
    error: null,
    isFetching: false,
    isLoading: false,
    refetch: rs.fn(),
    ...overrides,
  });
  tableDataApi.useReadCellValueMutation.mockReturnValue({
    isError: false,
    isPending: false,
    mutate: rs.fn(),
  });
}

function seedRowsQueryWithRawClipboardValues() {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, { columns: [] }),
    error: null,
    isError: false,
  });
  tableDataApi.useReadRowsQuery.mockReturnValue({
    data: create(ReadRowsResponseSchema, {
      resultSet: create(TableResultSetSchema, {
        columns: [
          create(TableResultColumnSchema, {
            columnName: "measurement",
            dataType: DataType.FLOAT,
            rawType: "double precision",
          }),
          create(TableResultColumnSchema, {
            columnName: "observed_at",
            dataType: DataType.TIMESTAMP,
            rawType: "timestamptz",
          }),
        ],
        rows: [
          create(TableResultRowSchema, {
            rowKey: "row-0",
            values: [
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "doubleValue", value: 1234.567_891_23 },
                }),
              }),
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: {
                    case: "timestampValue",
                    value: "2024-01-01 12:00:00.123456+00",
                  },
                }),
              }),
            ],
          }),
        ],
      }),
    }),
    dataUpdatedAt: 0,
    error: null,
    isFetching: false,
    isLoading: false,
    refetch: rs.fn(),
  });
  tableDataApi.useReadCellValueMutation.mockReturnValue({
    isError: false,
    isPending: false,
    mutate: rs.fn(),
  });
}

function seedMeasurementColumnCatalog() {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, {
      columns: [
        create(ColumnSchema, {
          columnName: "measurement",
          dataType: DataType.FLOAT,
          rawType: "double precision",
        }),
        create(ColumnSchema, {
          columnName: "observed_at",
          dataType: DataType.TIMESTAMP,
          rawType: "timestamptz",
        }),
      ],
    }),
    error: null,
    isError: false,
  });
}

function seedRowsQueryWithCellSelectionValues() {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, { columns: [] }),
    error: null,
    isError: false,
  });
  tableDataApi.useReadRowsQuery.mockReturnValue({
    data: create(ReadRowsResponseSchema, {
      resultSet: create(TableResultSetSchema, {
        columns: [
          create(TableResultColumnSchema, {
            columnName: "first_name",
            dataType: DataType.STRING,
            rawType: "text",
          }),
          create(TableResultColumnSchema, {
            columnName: "last_name",
            dataType: DataType.STRING,
            rawType: "text",
          }),
        ],
        rows: [
          create(TableResultRowSchema, {
            rowKey: "row-0",
            values: [
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: "Ada" },
                }),
              }),
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: "Lovelace" },
                }),
              }),
            ],
          }),
          create(TableResultRowSchema, {
            rowKey: "row-1",
            values: [
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: "Grace" },
                }),
              }),
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: "Hopper" },
                }),
              }),
            ],
          }),
        ],
      }),
    }),
    dataUpdatedAt: 0,
    error: null,
    isFetching: false,
    isLoading: false,
    refetch: rs.fn(),
  });
  tableDataApi.useReadCellValueMutation.mockReturnValue({
    isError: false,
    isPending: false,
    mutate: rs.fn(),
  });
}

function seedRowsQueryWithExpandableValues() {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, { columns: [] }),
    error: null,
    isError: false,
  });
  tableDataApi.useReadRowsQuery.mockReturnValue({
    data: create(ReadRowsResponseSchema, {
      resultSet: create(TableResultSetSchema, {
        columns: [
          create(TableResultColumnSchema, {
            columnName: "metadata",
            dataType: DataType.JSON,
            rawType: "jsonb",
          }),
          create(TableResultColumnSchema, {
            columnName: "tags",
            dataType: DataType.ARRAY,
            rawType: "text[]",
          }),
        ],
        rows: [
          create(TableResultRowSchema, {
            rowKey: "row-0",
            values: [
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: {
                    case: "jsonValue",
                    value: '{"tier":"enterprise","seats":250}',
                  },
                }),
              }),
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: {
                    case: "stringValue",
                    value: "{demo,querylane,product}",
                  },
                }),
              }),
            ],
          }),
        ],
      }),
    }),
    dataUpdatedAt: 0,
    error: null,
    isFetching: false,
    isLoading: false,
    refetch: rs.fn(),
  });
  tableDataApi.useReadCellValueMutation.mockReturnValue({
    isError: false,
    isPending: false,
    mutate: rs.fn(),
  });
}

function seedRowsQueryWithTruncatedCell(mutateAsync: ReturnType<typeof rs.fn>) {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, { columns: [] }),
    error: null,
    isError: false,
  });
  tableDataApi.useReadRowsQuery.mockReturnValue({
    data: create(ReadRowsResponseSchema, {
      resultSet: create(TableResultSetSchema, {
        columns: [
          create(TableResultColumnSchema, {
            columnName: "notes",
            dataType: DataType.STRING,
            mayTruncate: true,
            rawType: "text",
          }),
        ],
        rows: [
          create(TableResultRowSchema, {
            rowKey: "row-0",
            values: [
              create(TableCellSchema, {
                fullSizeBytes: 17n,
                fullValueToken: "token-notes",
                truncated: true,
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: "the com" },
                }),
              }),
            ],
          }),
        ],
      }),
    }),
    dataUpdatedAt: 0,
    error: null,
    isFetching: false,
    isLoading: false,
    refetch: rs.fn(),
  });
  tableDataApi.useReadCellValueMutation.mockReturnValue({
    isError: false,
    isPending: false,
    mutate: rs.fn(),
    mutateAsync,
  });
}

function seedRowsQueryError(
  error: Error,
  retainedData?: ReadRowsResponse,
  lastSuccessfulData?: ReadRowsResponse
) {
  tableApi.useListTableColumnsQuery.mockReturnValue({
    data: create(ListTableColumnsResponseSchema, { columns: [] }),
    error: null,
    isError: false,
  });
  tableDataApi.useReadRowsQuery.mockReturnValue({
    data: retainedData,
    error,
    isFetching: false,
    isLoading: false,
    lastSuccessfulData,
    refetch: rs.fn(),
  });
  tableDataApi.useReadCellValueMutation.mockReturnValue({
    isError: false,
    isPending: false,
    mutate: rs.fn(),
  });
}

function createLiveQueryLimitError() {
  const error = new ConnectError(
    "live query concurrency limit reached",
    Code.ResourceExhausted
  );
  error.details = [
    {
      debug: {
        domain: "console.querylane.dev",
        metadata: { scope: "instance" },
        reason: "LIVE_QUERY_LIMIT_EXCEEDED",
      },
      type: "google.rpc.ErrorInfo",
      value: new Uint8Array([1]),
    },
  ];
  return error;
}

function setupTableDataGridIntegrationTest() {
  // No shared query/mutation state needs seeding beyond the rs.mock defaults.
}

function teardownTableDataGridIntegrationTest() {
  cleanup();
  rs.clearAllMocks();
  restoreRealTimers();
  useRefreshSettingsStore.getState().setRefreshIntervalMs(null);
  useTableColumnLayoutSettingsStore.setState({ layouts: {} });
}

describe("table data grid query setup", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("keeps prior rows visible with a refreshing pill while placeholder data is shown", () => {
    seedRowsQuery(1, { isFetching: true, isPlaceholderData: true });

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    expect(
      screen.getByRole("status", { name: "Refreshing data" })
    ).toBeTruthy();
    expect(screen.getByText("Refreshing rows…")).toBeTruthy();
    expect(screen.getByTestId("data-grid")).toBeTruthy();
  });
});

function referencedRowQueryResult(
  state: "error" | "paused" | "success",
  data: ReadRowsResponse
) {
  return {
    data: state === "paused" ? undefined : data,
    dataUpdatedAt: 0,
    error: state === "error" ? new Error("target read failed") : null,
    fetchStatus: state === "paused" ? "paused" : "idle",
    isError: state === "error",
    isFetching: false,
    isLoading: false,
    isPending: state === "paused",
    refetch: rs.fn(),
  };
}

describe("table data grid foreign key references", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("opens a compact referenced-row preview from a foreign key cell", async () => {
    const user = userEvent.setup();
    let targetQueryState: "error" | "paused" | "success" = "success";
    const shipmentsName =
      "instances/prod/databases/app/schemas/shipping/tables/shipments";
    const carriersName =
      "instances/prod/databases/app/schemas/public/tables/carriers";

    tableApi.useListTableColumnsQuery.mockImplementation((input) => {
      if (input.parent === carriersName) {
        return {
          data: create(ListTableColumnsResponseSchema, {
            columns: [
              create(ColumnSchema, {
                columnName: "id",
                dataType: DataType.INTEGER,
              }),
              create(ColumnSchema, {
                columnName: "name",
                dataType: DataType.STRING,
              }),
            ],
          }),
          error: null,
          isError: false,
        };
      }
      return {
        data: create(ListTableColumnsResponseSchema, { columns: [] }),
        error: null,
        isError: false,
      };
    });
    tableDataApi.useReadRowsQuery.mockImplementation((request) => {
      if (request.name === carriersName) {
        const targetData = create(ReadRowsResponseSchema, {
          resultSet: create(TableResultSetSchema, {
            columns: [
              create(TableResultColumnSchema, {
                columnName: "id",
                dataType: DataType.INTEGER,
                rawType: "int4",
              }),
              create(TableResultColumnSchema, {
                columnName: "name",
                dataType: DataType.STRING,
                rawType: "text",
              }),
            ],
            rows: [
              create(TableResultRowSchema, {
                rowKey: "carrier-214",
                values: [
                  create(TableCellSchema, {
                    value: create(TableValueSchema, {
                      kind: { case: "int64Value", value: 214n },
                    }),
                  }),
                  create(TableCellSchema, {
                    value: create(TableValueSchema, {
                      kind: {
                        case: "stringValue",
                        value: "Maersk Logistics",
                      },
                    }),
                  }),
                ],
              }),
            ],
          }),
        });
        return referencedRowQueryResult(targetQueryState, targetData);
      }
      return {
        data: create(ReadRowsResponseSchema, {
          resultSet: create(TableResultSetSchema, {
            columns: [
              create(TableResultColumnSchema, {
                columnName: "carrier_id",
                dataType: DataType.INTEGER,
                rawType: "int4",
              }),
            ],
            rows: [
              create(TableResultRowSchema, {
                rowKey: "shipment-1",
                values: [
                  create(TableCellSchema, {
                    value: create(TableValueSchema, {
                      kind: { case: "int64Value", value: 214n },
                    }),
                  }),
                ],
              }),
            ],
          }),
        }),
        dataUpdatedAt: 0,
        error: null,
        isFetching: false,
        isLoading: false,
        refetch: rs.fn(),
      };
    });
    tableDataApi.useReadCellValueMutation.mockReturnValue({
      isError: false,
      isPending: false,
      mutate: rs.fn(),
    });

    render(
      <TableDataGrid
        foreignKeyReferences={[
          {
            sourceColumns: ["carrier_id"],
            targetColumns: ["id"],
            targetTableName: carriersName,
          },
        ]}
        name={shipmentsName}
        renderOpenReferencedTableLink={(tableName, onNavigate) => (
          <a
            href={`/explorer?table=${encodeURIComponent(tableName)}`}
            onClick={(event) => {
              event.preventDefault();
              onNavigate?.();
            }}
          >
            Open table
          </a>
        )}
      />
    );

    await user.click(
      screen.getByRole("button", {
        name: "Open carrier_id reference 214",
      })
    );

    const trigger = screen.getByRole("button", {
      name: "Open carrier_id reference 214",
    });
    const preview = screen.getByRole("dialog", {
      name: "public.carriers",
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(preview.getAttribute("data-querylane-slot")).toBe("popover-content");
    expect(
      within(preview).getByRole("status", { name: "Referenced row loaded" })
    ).toBeTruthy();
    expect(within(preview).getByText("Maersk Logistics")).toBeTruthy();
    expect(
      within(preview).queryByRole("button", { name: "Filter" })
    ).toBeNull();
    expect(
      within(preview).queryByRole("button", { name: "Rows per page" })
    ).toBeNull();

    const targetReadCall = tableDataApi.useReadRowsQuery.mock.calls.find(
      ([request]) => request.name === carriersName
    );
    expect(targetReadCall?.[0].pageSize).toBe(1);
    expect(targetReadCall?.[0].filter?.node).toMatchObject({
      case: "group",
      value: {
        children: [
          {
            node: {
              case: "predicate",
              value: {
                column: "id",
                operator: RowPredicate_Operator.EQUAL,
                values: [{ kind: { case: "int64Value", value: 214n } }],
              },
            },
          },
        ],
      },
    });

    const openTableLink = screen.getByRole("link", { name: "Open table" });
    expect(openTableLink.getAttribute("href")).toBe(
      `/explorer?table=${encodeURIComponent(carriersName)}`
    );
    await user.click(openTableLink);
    expect(
      screen.queryByRole("dialog", { name: "public.carriers" })
    ).toBeNull();

    targetQueryState = "paused";
    await user.click(trigger);
    expect(
      screen.getByRole("status", { name: "Waiting for connection" })
    ).toBeTruthy();
    expect(screen.getByText("Waiting for connection")).toBeTruthy();
    expect(screen.queryByText("Referenced row not found.")).toBeNull();
    await user.keyboard("{Escape}");

    targetQueryState = "error";
    await user.click(trigger);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Maersk Logistics")).toBeNull();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: "public.carriers" })
    ).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });
  });
});

describe("table data grid row interactions", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("keeps the row drawer number field digit-only with localized digits and no inline steppers", async () => {
    const user = userEvent.setup();
    seedRowsQuery(12);

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    const firstExpandButton = screen
      .getAllByRole("button", { name: "Expand row" })
      .at(0);
    if (!firstExpandButton) {
      throw new Error("Expected at least one row expansion button.");
    }
    await user.click(firstExpandButton);

    expect(
      screen.queryByRole("button", { name: "Previous row number" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Next row number" })
    ).toBeNull();

    const rowNumber = screen.getByRole("textbox", { name: "Row number" });
    await user.clear(rowNumber);
    await user.type(rowNumber, "a６b{Enter}");

    if (!(rowNumber instanceof HTMLInputElement)) {
      throw new TypeError("Expected row-number input");
    }
    expect(rowNumber.value).toBe("6");
    expect(screen.getByText("user-5", { selector: "pre" })).toBeTruthy();
  });

  test("auto refreshes on the global interval and resets after manual refresh", async () => {
    rs.useFakeTimers();
    const refetch = rs.fn().mockResolvedValue(undefined);
    useRefreshSettingsStore.getState().setRefreshIntervalMs(60_000);
    seedRowsQuery(1, {
      dataUpdatedAt: Date.now(),
      refetch,
    });

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    await rs.advanceTimersByTimeAsync(59_999);
    expect(refetch).not.toHaveBeenCalled();

    await rs.advanceTimersByTimeAsync(1);
    expect(refetch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Refresh rows" }));
    expect(refetch).toHaveBeenCalledTimes(2);

    await rs.advanceTimersByTimeAsync(59_999);
    expect(refetch).toHaveBeenCalledTimes(2);

    await rs.advanceTimersByTimeAsync(1);
    expect(refetch).toHaveBeenCalledTimes(3);
  });

  test("does not overwrite an active text selection when copying from the grid", () => {
    const writeText = rs.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    seedRowsQuery(1);

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    const selectedText = screen.getByText("user-0");
    const range = document.createRange();
    range.selectNodeContents(selectedText);
    const selection = globalThis.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];
    const copiedRow = gridProps?.rows?.[0];
    const copiedColumn = gridProps?.columns?.find(
      (column) => column.key === "email"
    );
    if (!(gridProps?.onCellCopy && copiedRow && copiedColumn)) {
      throw new Error("Expected grid copy props.");
    }
    gridProps.onCellCopy(
      { column: copiedColumn, row: copiedRow },
      clipboardEvent(screen.getByTestId("data-grid"))
    );

    expect(writeText).not.toHaveBeenCalled();
    selection?.removeAllRanges();
  });
});

describe("table data grid cell selection", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("extends cell selection with Shift+Arrow and clears it with Escape", () => {
    seedRowsQueryWithCellSelectionValues();

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/people" />
    );

    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];
    const firstRow = gridProps?.rows?.[0];
    const secondRow = gridProps?.rows?.[1];
    const firstNameColumn = gridProps?.columns?.find(
      (column) => column.key === "first_name"
    );
    if (
      !(
        gridProps?.onCellMouseDown &&
        gridProps.onCellKeyDown &&
        gridProps.onCellCopy &&
        firstRow &&
        secondRow &&
        firstNameColumn
      )
    ) {
      throw new Error("Expected keyboard cell selection props.");
    }

    const activeColumn = { ...firstNameColumn, idx: 2 };
    const preventDefault = rs.fn();
    const preventGridDefault = rs.fn();
    const setActivePosition = rs.fn();
    gridProps.onCellMouseDown(
      { column: activeColumn, row: firstRow, rowIdx: 0 },
      {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        preventDefault,
        preventGridDefault,
        shiftKey: false,
      }
    );
    gridProps.onCellKeyDown(
      {
        column: activeColumn,
        mode: "ACTIVE",
        row: firstRow,
        rowIdx: 0,
        setActivePosition,
      },
      {
        altKey: false,
        ctrlKey: false,
        key: "ArrowDown",
        metaKey: false,
        preventDefault,
        preventGridDefault,
        shiftKey: true,
      }
    );
    gridProps.onCellCopy(
      { column: firstNameColumn, row: secondRow },
      clipboardEvent(screen.getByTestId("data-grid"))
    );

    expect(writeClipboardMock).toHaveBeenLastCalledWith("Ada\nGrace");
    expect(setActivePosition).toHaveBeenCalledWith(
      { idx: 2, rowIdx: 1 },
      { shouldFocus: true }
    );

    gridProps.onCellKeyDown(
      {
        column: activeColumn,
        mode: "ACTIVE",
        row: secondRow,
        rowIdx: 1,
        setActivePosition,
      },
      {
        altKey: false,
        ctrlKey: false,
        key: "Escape",
        metaKey: false,
        preventDefault,
        preventGridDefault,
        shiftKey: false,
      }
    );
    gridProps.onCellCopy(
      { column: firstNameColumn, row: secondRow },
      clipboardEvent(screen.getByTestId("data-grid"))
    );

    expect(writeClipboardMock).toHaveBeenLastCalledWith("Grace");
  });
});

describe("table data grid cell selection navigation", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("navigates cell selection to row and grid edges", () => {
    seedRowsQueryWithCellSelectionValues();

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/people" />
    );

    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];
    const firstRow = gridProps?.rows?.[0];
    const secondRow = gridProps?.rows?.[1];
    const firstNameColumn = gridProps?.columns?.find(
      (column) => column.key === "first_name"
    );
    const lastNameColumn = gridProps?.columns?.find(
      (column) => column.key === "last_name"
    );
    if (
      !(
        gridProps?.onCellMouseDown &&
        gridProps.onCellKeyDown &&
        gridProps.onCellCopy &&
        firstRow &&
        secondRow &&
        firstNameColumn &&
        lastNameColumn
      )
    ) {
      throw new Error("Expected edge navigation props.");
    }

    const preventDefault = rs.fn();
    const preventGridDefault = rs.fn();
    const setActivePosition = rs.fn();
    const firstColumn = { ...firstNameColumn, idx: 2 };
    const lastColumn = { ...lastNameColumn, idx: 3 };
    const baseKeyboardEvent = {
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      preventDefault,
      preventGridDefault,
      shiftKey: false,
    };
    gridProps.onCellMouseDown(
      { column: firstColumn, row: firstRow, rowIdx: 0 },
      {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        preventDefault,
        preventGridDefault,
        shiftKey: false,
      }
    );

    gridProps.onCellKeyDown(
      {
        column: firstColumn,
        mode: "ACTIVE",
        row: firstRow,
        rowIdx: 0,
        setActivePosition,
      },
      { ...baseKeyboardEvent, key: "End" }
    );
    gridProps.onCellKeyDown(
      {
        column: lastColumn,
        mode: "ACTIVE",
        row: firstRow,
        rowIdx: 0,
        setActivePosition,
      },
      {
        ...baseKeyboardEvent,
        ctrlKey: true,
        key: "ArrowDown",
        shiftKey: true,
      }
    );
    gridProps.onCellCopy(
      { column: lastNameColumn, row: secondRow },
      clipboardEvent(screen.getByTestId("data-grid"))
    );

    expect(writeClipboardMock).toHaveBeenLastCalledWith("Lovelace\nHopper");

    gridProps.onCellKeyDown(
      {
        column: lastColumn,
        mode: "ACTIVE",
        row: secondRow,
        rowIdx: 1,
        setActivePosition,
      },
      { ...baseKeyboardEvent, ctrlKey: true, key: "Home" }
    );
    expect(setActivePosition).toHaveBeenLastCalledWith(
      { idx: 2, rowIdx: 0 },
      { shouldFocus: true }
    );
  });

  test("extends cell selection by one visible viewport with PageDown", () => {
    seedRowsQuery(25);

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/people" />
    );

    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];
    const firstRow = gridProps?.rows?.[0];
    const emailColumn = gridProps?.columns?.find(
      (column) => column.key === "email"
    );
    if (
      !(
        gridProps?.onCellMouseDown &&
        gridProps.onCellKeyDown &&
        firstRow &&
        emailColumn
      )
    ) {
      throw new Error("Expected page navigation props.");
    }

    const grid = document.createElement("div");
    grid.className = "rdg";
    Object.defineProperty(grid, "clientHeight", { value: 356 });
    const activeColumn = { ...emailColumn, idx: 2 };
    const setActivePosition = rs.fn();
    const preventDefault = rs.fn();
    const preventGridDefault = rs.fn();
    gridProps.onCellMouseDown(
      { column: activeColumn, row: firstRow, rowIdx: 0 },
      {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        preventDefault,
        preventGridDefault,
        shiftKey: false,
      }
    );

    gridProps.onCellKeyDown(
      {
        column: activeColumn,
        mode: "ACTIVE",
        row: firstRow,
        rowIdx: 0,
        setActivePosition,
      },
      {
        altKey: false,
        ctrlKey: false,
        currentTarget: grid,
        key: "PageDown",
        metaKey: false,
        preventDefault,
        preventGridDefault,
        shiftKey: true,
      }
    );

    expect(setActivePosition).toHaveBeenCalledWith(
      { idx: 2, rowIdx: 10 },
      { shouldFocus: true }
    );
  });
});

describe("table data grid cell selection full values", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("resolves truncated values before copying selected cells", async () => {
    const mutateAsync = rs.fn().mockResolvedValue({
      value: create(TableCellSchema, {
        value: create(TableValueSchema, {
          kind: { case: "stringValue", value: "the complete text" },
        }),
      }),
    });
    seedRowsQueryWithTruncatedCell(mutateAsync);

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];
    const row = gridProps?.rows?.[0];
    const notesColumn = gridProps?.columns?.find(
      (gridColumn) => gridColumn.key === "notes"
    );
    if (
      !(
        gridProps?.onCellMouseDown &&
        gridProps.onCellCopy &&
        row &&
        notesColumn
      )
    ) {
      throw new Error("Expected truncated cell selection props.");
    }
    gridProps.onCellMouseDown(
      { column: { ...notesColumn, idx: 2 }, row, rowIdx: 0 },
      {
        button: 0,
        ctrlKey: false,
        metaKey: false,
        preventDefault: rs.fn(),
        preventGridDefault: rs.fn(),
        shiftKey: false,
      }
    );
    gridProps.onCellCopy(
      { column: notesColumn, row },
      clipboardEvent(screen.getByTestId("data-grid"))
    );

    const getText = writeClipboardDeferredMock.mock.calls[0]?.[0];
    if (getText === undefined) {
      throw new Error("Expected deferred clipboard text callback");
    }
    await expect(getText()).resolves.toBe("the complete text");
  });
});

describe("table data grid truncated-cell copy", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("resolves truncated cells when copying a row as INSERT", async () => {
    const user = userEvent.setup();
    const mutateAsync = rs.fn().mockResolvedValue({
      value: create(TableCellSchema, {
        value: create(TableValueSchema, {
          kind: { case: "stringValue", value: "the complete text" },
        }),
      }),
    });
    seedRowsQueryWithTruncatedCell(mutateAsync);

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    openCellContextMenu("notes", 0);
    await user.click(
      screen.getByRole("menuitem", { name: "Copy row as INSERT" })
    );

    expect(writeClipboardDeferredMock).toHaveBeenCalledTimes(1);
    const getText = writeClipboardDeferredMock.mock.calls[0]?.[0];
    if (getText === undefined) {
      throw new Error("Expected deferred clipboard text callback");
    }
    await expect(getText()).resolves.toBe(
      `INSERT INTO "public"."customers" ("notes") VALUES\n  ('the complete text');\n`
    );
  });
});

describe("table data grid value dialogs", () => {
  afterEach(() => {
    cleanup();
    rs.clearAllMocks();
    rs.useRealTimers();
    useRefreshSettingsStore.getState().setRefreshIntervalMs(null);
  });

  test("keeps expanded grid data value expansion to one dialog at a time", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithExpandableValues();

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/products" />
    );

    await user.click(screen.getByRole("button", { name: "Expand data grid" }));

    const expandedGrid = screen.getByRole("dialog", {
      name: "Expanded data grid",
    });
    const metadataExpand = within(expandedGrid).getByRole("button", {
      name: "View full JSON for metadata",
    });
    const tagsExpand = within(expandedGrid).getByRole("button", {
      name: "View full array for tags",
    });

    fireEvent.click(metadataExpand);

    expect(screen.getByRole("dialog", { name: "metadata JSON" })).toBeTruthy();

    fireEvent.click(tagsExpand);

    await waitFor(() => {
      expect(screen.getAllByRole("dialog", { hidden: true }).length).toBe(2);
    });
    expect(screen.queryByRole("dialog", { name: "tags array" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "metadata JSON" })).toBeTruthy();
    expect(
      screen.getByRole("dialog", { name: "Expanded data grid" })
    ).toBeTruthy();
  });
});

describe("table data grid column layout", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);

  test("clears a no-op layout after opting back out of column projection", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    seedMeasurementColumnCatalog();

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/measurements" />
    );
    const columnControl = screen.getByRole("button", { name: "Columns" });
    expect(columnControl.textContent).toBe("");
    await user.click(columnControl);

    const projection = screen.getByRole("switch", {
      name: "Fetch visible columns only",
    });
    await user.click(projection);
    await user.click(projection);

    await waitFor(() => {
      expect(
        screen.getByRole<HTMLButtonElement>("button", {
          name: "Reset columns",
        }).disabled
      ).toBe(true);
    });
    expect(
      useTableColumnLayoutSettingsStore.getState().layouts[
        "instances/prod/databases/app/schemas/public/tables/measurements"
      ]
    ).toBeUndefined();
  });

  test("reorders and persists columns dragged by their grid headers", async () => {
    const tableName =
      "instances/prod/databases/app/schemas/public/tables/measurements";
    seedRowsQueryWithRawClipboardValues();
    render(<TableDataGrid name={tableName} />);
    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];

    expect(
      gridProps?.columns?.slice(2).map((column) => column.draggable)
    ).toEqual([true, true]);
    expect(gridProps?.onColumnsReorder).toBeTypeOf("function");

    act(() => {
      gridProps?.onColumnsReorder?.("observed_at", "measurement");
    });

    await waitFor(() => {
      expect(
        reactDataGrid.dataGrid.mock.calls
          .at(-1)?.[0]
          ?.columns?.map((column) => column.key)
      ).toEqual(["__select", EXPAND_COLUMN_KEY, "observed_at", "measurement"]);
    });
    expect(
      useTableColumnLayoutSettingsStore.getState().layouts[tableName]?.order
    ).toEqual(["observed_at", "measurement"]);
  });

  test("resets visibility and order to the database layout", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/measurements" />
    );
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "measurement" }));
    await user.click(
      screen.getByRole("button", { name: "Move observed_at up" })
    );

    await user.click(screen.getByRole("button", { name: "Reset columns" }));

    await waitFor(() => {
      expect(
        reactDataGrid.dataGrid.mock.calls
          .at(-1)?.[0]
          ?.columns?.map((column) => column.key)
      ).toEqual(["__select", EXPAND_COLUMN_KEY, "measurement", "observed_at"]);
    });
  });

  test("keeps hidden values in row copy output", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/measurements" />
    );
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "measurement" }));
    await user.keyboard("{Escape}");

    openCellContextMenu("observed_at", 0);
    await user.click(screen.getByRole("menuitem", { name: "Copy row" }));

    expect(writeClipboardMock).toHaveBeenLastCalledWith(
      "1234.56789123\t2024-01-01 12:00:00.123456+00"
    );
  });

  test("keeps hidden columns available to filters and sorts", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/measurements" />
    );
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "measurement" }));
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(screen.getByRole("combobox", { name: "Filter column" }));
    // The filter column picker labels each option with its raw type.
    expect(
      await screen.findByRole("option", {
        name: "measurement double precision",
      })
    ).toBeTruthy();
    await user.keyboard("{Escape}{Escape}");

    await user.click(screen.getByRole("button", { name: "Sort" }));
    await user.click(screen.getByRole("combobox", { name: "Add sort column" }));
    expect(
      await screen.findByRole("option", { name: "measurement" })
    ).toBeTruthy();
  });

  test("keeps actions frozen and restores a data column's frozen state after hide and show", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/measurements" />
    );
    const openMeasurementOptions = () =>
      user.click(
        screen.getByRole("button", {
          name: "Open options for column measurement",
        })
      );
    await openMeasurementOptions();
    const freeze = await screen.findByRole("menuitem", {
      name: "Freeze column",
    });
    await user.click(freeze);
    await waitFor(() => {
      expect(freeze.isConnected).toBe(false);
    });

    await openMeasurementOptions();
    const hide = await screen.findByRole("menuitem", { name: "Hide column" });
    await user.click(hide);
    await waitFor(() => {
      expect(hide.isConnected).toBe(false);
    });

    // The action region (select → expand) is always pinned left so the row
    // checkbox and expand affordance stay reachable while data columns scroll.
    expect(
      reactDataGrid.dataGrid.mock.calls
        .at(-1)?.[0]
        ?.columns?.find((column) => column.key === "__select")?.frozen
    ).toBe(true);

    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "measurement" }));

    await waitFor(() => {
      expect(
        reactDataGrid.dataGrid.mock.calls
          .at(-1)?.[0]
          ?.columns?.find((column) => column.key === "measurement")?.frozen
      ).toBe(true);
    });
  });
});

describe("table data grid local state", () => {
  afterEach(() => {
    cleanup();
    rs.clearAllMocks();
  });

  test("clears local selection and the row drawer after navigation", async () => {
    const user = userEvent.setup();
    seedRowsQuery(3);

    const { rerender } = render(
      <StrictMode>
        <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
      </StrictMode>
    );
    const gridProps = reactDataGrid.dataGrid.mock.calls.at(-1)?.[0];
    if (!gridProps?.onSelectedRowsChange) {
      throw new Error("Expected the data grid to expose row selection.");
    }
    act(() => gridProps.onSelectedRowsChange?.(new Set(["row-0"])));
    const firstExpandButton = screen
      .getAllByRole("button", { name: "Expand row" })
      .at(0);
    if (!firstExpandButton) {
      throw new Error("Expected row expansion button.");
    }
    await user.click(firstExpandButton);

    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(
      screen.getByRole("dialog", { name: "public.customers" })
    ).toBeTruthy();

    rerender(
      <StrictMode>
        <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/orders" />
      </StrictMode>
    );

    await waitFor(() => {
      expect(screen.queryByText("1 selected")).toBeNull();
      expect(
        screen.queryByRole("dialog", { name: "public.orders" })
      ).toBeNull();
    });
  });

  test("keeps filters and sorting local to the grid", async () => {
    const user = userEvent.setup();
    seedRowsQuery(3);
    tableApi.useListTableColumnsQuery.mockReturnValue({
      data: create(ListTableColumnsResponseSchema, {
        columns: [
          create(ColumnSchema, {
            columnName: "email",
            dataType: DataType.STRING,
          }),
        ],
      }),
      error: null,
      isError: false,
      refetch: rs.fn(),
    });

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.type(
      screen.getByRole("textbox", { name: "Filter value" }),
      "alice@example.com{Enter}"
    );
    await user.click(screen.getByRole("button", { name: "Sort" }));
    await user.click(screen.getByRole("combobox", { name: "Add sort column" }));
    await user.click(await screen.findByRole("option", { name: "email" }));

    await waitFor(() => {
      const request = tableDataApi.useReadRowsQuery.mock.calls.at(-1)?.[0];
      expect(request?.filter?.node.case).toBe("group");
      expect(request?.filter?.node.value).toMatchObject({
        children: [
          {
            node: {
              case: "predicate",
              value: {
                column: "email",
                operator: RowPredicate_Operator.EQUAL,
                values: [
                  {
                    kind: {
                      case: "stringValue",
                      value: "alice@example.com",
                    },
                  },
                ],
              },
            },
          },
        ],
      });
      expect(request?.orderBy).toMatchObject([
        { column: "email", direction: RowOrder_Direction.ASC },
      ]);
    });
    expect(screen.getByRole("button", { name: "Filter 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sort 1" })).toBeTruthy();
  });
});

describe("table data grid error recovery", () => {
  afterEach(() => {
    cleanup();
    rs.clearAllMocks();
  });

  test("renders Querylane live-query saturation with retry guidance", () => {
    seedRowsQueryError(createLiveQueryLimitError());

    render(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    expect(screen.getByText("Query limit reached")).toBeTruthy();
    expect(
      screen.getByText(
        "Another query or export is using the available capacity. Try again when it finishes."
      )
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: RETRY_BUTTON_RE })).toBeTruthy();
  });

  test("lets users clear a local filter invalidated by a schema change", async () => {
    const user = userEvent.setup();
    seedRowsQuery(1);
    tableApi.useListTableColumnsQuery.mockReturnValue({
      data: create(ListTableColumnsResponseSchema, {
        columns: [
          create(ColumnSchema, {
            columnName: "email",
            dataType: DataType.STRING,
          }),
        ],
      }),
      error: null,
      isError: false,
      refetch: rs.fn(),
    });

    const grid = (
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );
    const { rerender } = render(grid);
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.type(
      screen.getByRole("textbox", { name: "Filter value" }),
      "alice@example.com{Enter}"
    );
    expect(screen.getByRole("button", { name: "Filter 1" })).toBeTruthy();

    tableApi.useListTableColumnsQuery.mockReturnValue({
      data: create(ListTableColumnsResponseSchema, {
        columns: [
          create(ColumnSchema, {
            columnName: "active",
            dataType: DataType.BOOLEAN,
          }),
        ],
      }),
      error: null,
      isError: false,
      refetch: rs.fn(),
    });
    rerender(
      <TableDataGrid name="instances/prod/databases/app/schemas/public/tables/customers" />
    );

    expect(
      screen.getByRole("heading", { name: "Filter not applied" })
    ).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain(
      "email is not available."
    );
    expect(screen.queryByRole("button", { name: "Export" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Filter not applied" })
      ).toBeNull();
      expect(screen.getByRole("button", { name: "Filter" })).toBeTruthy();
      const request = tableDataApi.useReadRowsQuery.mock.calls.at(-1)?.[0];
      expect(request).toBeDefined();
      expect(request?.filter).toBeUndefined();
    });
  });

  test("keeps Previous page enabled while disabling Next page during an in-flight fetch", async () => {
    const user = userEvent.setup();
    const tableName =
      "instances/prod/databases/app/schemas/public/tables/customers";
    let fetching = false;
    tableApi.useListTableColumnsQuery.mockReturnValue({
      data: create(ListTableColumnsResponseSchema, { columns: [] }),
      error: null,
      isError: false,
    });
    tableDataApi.useReadRowsQuery.mockImplementation((request) => ({
      data: create(ReadRowsResponseSchema, {
        nextPageToken: request.pageToken === "" ? "page-2" : "page-3",
        resultSet: create(TableResultSetSchema, {
          columns: [
            create(TableResultColumnSchema, {
              columnName: "email",
              dataType: DataType.STRING,
              rawType: "text",
            }),
          ],
          rows: [
            create(TableResultRowSchema, {
              rowKey: request.pageToken || "row-1",
              values: [
                create(TableCellSchema, {
                  value: create(TableValueSchema, {
                    kind: {
                      case: "stringValue",
                      value: request.pageToken || "page-1@example.com",
                    },
                  }),
                }),
              ],
            }),
          ],
        }),
      }),
      dataUpdatedAt: 1,
      error: null,
      isFetching: fetching,
      isLoading: false,
      refetch: rs.fn(),
    }));

    const { rerender } = render(<TableDataGrid name={tableName} />);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(
      tableDataApi.useReadRowsQuery.mock.calls.at(-1)?.[0]?.pageToken
    ).toBe("page-2");

    fetching = true;
    rerender(<TableDataGrid name={tableName} />);

    // Previous stays enabled so operators can back out of a slow page load or
    // step backward through cached pages without losing keyboard focus.
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Previous page" })
        .disabled
    ).toBe(false);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Next page" })
        .disabled
    ).toBe(true);
  });

  test("recovers to page 1 when the server rejects a stale page token", async () => {
    const user = userEvent.setup();
    const tableName =
      "instances/prod/databases/app/schemas/public/tables/customers";
    const page1Response = create(ReadRowsResponseSchema, {
      nextPageToken: "stale-page-2",
      resultSet: create(TableResultSetSchema, {
        columns: [
          create(TableResultColumnSchema, {
            columnName: "email",
            dataType: DataType.STRING,
            rawType: "text",
          }),
        ],
        rows: [
          create(TableResultRowSchema, {
            rowKey: "row-1",
            values: [
              create(TableCellSchema, {
                value: create(TableValueSchema, {
                  kind: { case: "stringValue", value: "page-1@example.com" },
                }),
              }),
            ],
          }),
        ],
      }),
    });
    const invalidPageTokenError = new ConnectError(
      'invalid field "page_token": invalid page token: storage generation changed',
      Code.InvalidArgument,
      undefined,
      [
        {
          desc: BadRequestSchema,
          value: create(BadRequestSchema, {
            fieldViolations: [
              {
                description: "invalid page token: storage generation changed",
                field: "page_token",
              },
            ],
          }),
        },
      ]
    );
    const refetchSpy = rs.fn(() => Promise.resolve());
    tableApi.useListTableColumnsQuery.mockReturnValue({
      data: create(ListTableColumnsResponseSchema, { columns: [] }),
      error: null,
      isError: false,
    });
    tableDataApi.useReadRowsQuery.mockImplementation((request) => {
      if (request.pageToken === "stale-page-2") {
        return {
          data: undefined,
          dataUpdatedAt: 0,
          error: invalidPageTokenError,
          isFetching: false,
          isLoading: false,
          lastSuccessfulData: page1Response,
          refetch: refetchSpy,
        };
      }
      return {
        data: page1Response,
        dataUpdatedAt: 1,
        error: null,
        isFetching: false,
        isLoading: false,
        lastSuccessfulData: page1Response,
        refetch: refetchSpy,
      };
    });

    render(<TableDataGrid name={tableName} />);
    await user.click(screen.getByRole("button", { name: "Next page" }));

    expect(screen.getByText("Page cursor expired")).toBeTruthy();
    expect(screen.queryByText("Request rejected")).toBeNull();
    const reloadButton = screen.getByRole("button", {
      name: "Reload from page 1",
    });
    await user.click(reloadButton);

    await waitFor(() => {
      expect(
        tableDataApi.useReadRowsQuery.mock.calls.at(-1)?.[0]?.pageToken
      ).toBe("");
      expect(screen.queryByText("Page cursor expired")).toBeNull();
    });
    expect(refetchSpy).not.toHaveBeenCalled();
  });

  test("preserves the current page number without an impossible total when a later page returns zero rows alongside a row estimate", async () => {
    const user = userEvent.setup();
    const tableName =
      "instances/prod/databases/app/schemas/public/tables/customers";
    tableApi.useListTableColumnsQuery.mockReturnValue({
      data: create(ListTableColumnsResponseSchema, { columns: [] }),
      error: null,
      isError: false,
    });
    tableDataApi.useReadRowsQuery.mockImplementation((request) => ({
      data: create(ReadRowsResponseSchema, {
        nextPageToken: request.pageToken === "" ? "page-2" : "",
        resultSet: create(TableResultSetSchema, {
          columns: [
            create(TableResultColumnSchema, {
              columnName: "email",
              dataType: DataType.STRING,
              rawType: "text",
            }),
          ],
          rowCount: create(RowCountSchema, {
            status: RowCount_Status.ESTIMATED,
            value: 20n,
          }),
          rows:
            request.pageToken === ""
              ? [
                  create(TableResultRowSchema, {
                    rowKey: "row-1",
                    values: [
                      create(TableCellSchema, {
                        value: create(TableValueSchema, {
                          kind: {
                            case: "stringValue",
                            value: "page-1@example.com",
                          },
                        }),
                      }),
                    ],
                  }),
                ]
              : [],
        }),
      }),
      dataUpdatedAt: 1,
      error: null,
      isFetching: false,
      isLoading: false,
      refetch: rs.fn(),
    }));

    render(<TableDataGrid name={tableName} />);
    await user.click(screen.getByRole("button", { name: "Next page" }));

    expect(screen.getByText("Page 2")).toBeTruthy();
    expect(screen.queryByText("Page 1 of 1")).toBeNull();
    expect(screen.queryByText("Page 2 of ≈1")).toBeNull();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Previous page" })
        .disabled
    ).toBe(false);
  });
});

function SharedColumnSelectionGrid({
  tableName,
  onSelectionChange,
}: {
  tableName: string;
  onSelectionChange: (key: string, selection: string[] | undefined) => void;
}) {
  const tableKey = `table-data:${tableName}`;
  const [selection, updateSelection] = useState<string[] | undefined>([
    "measurement",
  ]);
  return (
    <ColumnSelectionContext
      value={{
        selections: selection === undefined ? {} : { [tableKey]: selection },
        setSelection: (key, next) => {
          onSelectionChange(key, next);
          updateSelection(next);
        },
      }}
    >
      <TableDataGrid name={tableName} />
    </ColumnSelectionContext>
  );
}

describe("bookmarked table data columns", () => {
  beforeEach(setupTableDataGridIntegrationTest);
  afterEach(teardownTableDataGridIntegrationTest);
  test("explicit catalog order remains shareable over a personal column order", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    const tableName =
      "instances/prod/databases/app/schemas/public/tables/measurements";
    useTableColumnLayoutSettingsStore.getState().setLayout(tableName, {
      order: ["observed_at", "measurement"],
      hiddenColumns: [],
    });
    const setOrder = rs.fn();
    render(
      <ColumnSelectionContext
        value={{
          selections: {},
          setSelection: rs.fn(),
          layout: {
            orders: {},
            sortings: {},
            setOrder,
            setSorting: rs.fn(),
            resetColumns: rs.fn(),
          },
        }}
      >
        <TableDataGrid name={tableName} />
      </ColumnSelectionContext>
    );
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(
      screen.getByRole("button", { name: "Move observed_at down" })
    );
    expect(setOrder).toHaveBeenCalledWith(`table-data:${tableName}`, [
      "measurement",
      "observed_at",
    ]);
  });
  test("restoring all columns keeps a shareable selection that can be reset", async () => {
    const user = userEvent.setup();
    seedRowsQueryWithRawClipboardValues();
    const tableName =
      "instances/prod/databases/app/schemas/public/tables/measurements";
    const tableKey = `table-data:${tableName}`;
    const setSelection = rs.fn();
    render(
      <SharedColumnSelectionGrid
        onSelectionChange={setSelection}
        tableName={tableName}
      />
    );
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "observed_at" }));
    expect(setSelection).toHaveBeenCalledWith(tableKey, [
      "measurement",
      "observed_at",
    ]);
    const reset = screen.getByRole("button", { name: "Reset columns" });
    expect(reset.getAttribute("disabled")).toBeNull();
    await user.click(reset);
    expect(setSelection).toHaveBeenLastCalledWith(tableKey, undefined);
    expect(reset.getAttribute("disabled")).not.toBeNull();
  });
  test.each([
    { selection: ["measurement"], observedAtVisible: false },
    {
      selection: ["measurement", "observed_at"],
      observedAtVisible: true,
    },
  ])(
    "bookmarked columns $selection override personal hidden columns",
    ({ selection, observedAtVisible }) => {
      seedRowsQueryWithRawClipboardValues();
      const tableName =
        "instances/prod/databases/app/schemas/public/tables/measurements";
      useTableColumnLayoutSettingsStore.getState().setLayout(tableName, {
        order: ["measurement", "observed_at"],
        hiddenColumns: ["measurement"],
      });
      render(
        <ColumnSelectionContext
          value={{
            selections: { [`table-data:${tableName}`]: selection },
            setSelection: rs.fn(),
          }}
        >
          <TableDataGrid name={tableName} />
        </ColumnSelectionContext>
      );
      expect(
        reactDataGrid.dataGrid.mock.calls
          .at(-1)?.[0]
          ?.columns?.some((column) => column.key === "observed_at")
      ).toBe(observedAtVisible);
      expect(
        reactDataGrid.dataGrid.mock.calls
          .at(-1)?.[0]
          ?.columns?.map((column) => column.key)
      ).toContain("measurement");
    }
  );
});
