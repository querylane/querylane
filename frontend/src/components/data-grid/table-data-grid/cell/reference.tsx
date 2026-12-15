import { create } from "@bufbuild/protobuf";
import type { MouseEvent } from "react";
import { useEffect, useRef, useState } from "react";
import type {
  ForeignKeyReferencePreview,
  RenderOpenReferencedTableLink,
} from "@/components/data-grid/table-data-grid/cell/reference-state";
import { RecordField } from "@/components/data-grid/table-data-grid/record/field";
import { Button } from "@/components/ui/buttons/button";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/feedback/alert";
import { Skeleton } from "@/components/ui/feedback/skeleton";
import { ReferenceButton } from "@/components/ui/querylane/buttons/reference-button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/querylane/overlays/popover";
import { formatTableCell } from "@/features/data-explorer/table-data/table-value-format";
import {
  useReadRowsQuery,
  useReadRowsQueryActions,
} from "@/hooks/api/table-data/rows";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { INTENT_PREFETCH_POLICY } from "@/lib/query/policy";
import { handleAsyncAction } from "@/lib/ui-action";
import type {
  ReadRowsRequest,
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  CellValueMode,
  ReadRowsRequestSchema,
  RowCountMode,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { RowIdentity_Source } from "@/protogen/querylane/console/v1alpha1/table_pb";

const ReferencedRowFields = ({
  columns,
  name,
  pkColumnSet,
  row,
}: {
  columns: TableResultColumn[];
  name: string;
  pkColumnSet: Set<string>;
  row: { values: TableCell[] };
}) => (
  <div className="space-y-3">
    {columns.map((column, index) => (
      <RecordField
        cell={row.values[index]}
        column={column}
        isPrimaryKey={pkColumnSet.has(column.columnName)}
        key={column.columnName}
        tableName={name}
      />
    ))}
  </div>
);

const ForeignKeyReferenceQueryState = ({
  columns,
  error,
  isError,
  isPaused,
  isPending,
  name,
  onRetry,
  pkColumnSet,
  row,
}: {
  columns: TableResultColumn[];
  error: unknown;
  isError: boolean;
  isPaused: boolean;
  isPending: boolean;
  name: string;
  onRetry: () => Promise<unknown>;
  pkColumnSet: Set<string>;
  row: { values: TableCell[] } | undefined;
}) => {
  if (isPaused) {
    return (
      <output
        aria-label="Waiting for connection"
        className="block space-y-1 py-4 text-center"
      >
        <span className="block font-medium">Waiting for connection</span>
        <span className="block text-sm text-muted-foreground">
          The referenced row will load when the connection returns.
        </span>
      </output>
    );
  }

  if (isPending) {
    return (
      <div className="space-y-3">
        <output aria-label="Loading referenced row" className="sr-only">
          Loading referenced row
        </output>
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn’t load referenced row</AlertTitle>
        <AlertDescription>
          <p>
            {
              normalizeAppUiError(error, {
                action: "read_rows",
                area: "data-explorer.foreign-key-reference",
                endpoint: "ReadRows",
                source: "query",
                surface: "inline",
              }).message
            }
          </p>
          <Button
            className="mt-3"
            onClick={handleAsyncAction(onRetry)}
            size="sm"
            type="button"
            variant="outline"
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (row) {
    return (
      <>
        <output aria-label="Referenced row loaded" className="sr-only">
          Referenced row loaded.
        </output>
        <ReferencedRowFields
          columns={columns}
          name={name}
          pkColumnSet={pkColumnSet}
          row={row}
        />
      </>
    );
  }

  return (
    <output className="block py-6 text-center text-sm text-muted-foreground">
      Referenced row not found.
    </output>
  );
};

const ForeignKeyReferenceContent = ({
  onNavigate,
  preview,
  request,
  renderOpenReferencedTableLink,
}: {
  onNavigate: () => void;
  preview: ForeignKeyReferencePreview;
  request: ReadRowsRequest;
  renderOpenReferencedTableLink?: RenderOpenReferencedTableLink | undefined;
}) => {
  const name = preview.reference.targetTableName;
  const rowsQuery = useReadRowsQuery(request, { enabled: false });
  const resultSet = rowsQuery.data?.resultSet;
  const row = resultSet?.rows[0];

  const pkColumnSet = new Set(
    resultSet?.rowIdentity?.source === RowIdentity_Source.PRIMARY_KEY
      ? resultSet.rowIdentity.columnNames
      : []
  );

  const handleRetry = async () => await rowsQuery.refetch();

  return (
    <>
      <PopoverHeader className="min-w-0 break-all" presentation="detail">
        <PopoverTitle className="min-w-0 break-all" presentation="identifier">
          {preview.targetLabel}
        </PopoverTitle>
        <PopoverDescription className="min-w-0 break-all">
          {preview.isComposite ? (
            "Referenced by the matching composite key."
          ) : (
            <>
              Referenced by {preview.sourceColumn} ={" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs break-all">
                {preview.displayValue}
              </code>
              .
            </>
          )}
        </PopoverDescription>
      </PopoverHeader>

      <div className="max-h-[min(28rem,calc(100dvh-10rem))] overflow-y-auto p-4">
        <ForeignKeyReferenceQueryState
          columns={resultSet?.columns ?? []}
          error={rowsQuery.error}
          isError={rowsQuery.isError}
          isPaused={rowsQuery.isPending && rowsQuery.fetchStatus === "paused"}
          isPending={rowsQuery.isPending}
          name={name}
          onRetry={handleRetry}
          pkColumnSet={pkColumnSet}
          row={row}
        />
      </div>

      {renderOpenReferencedTableLink ? (
        <div className="flex justify-end border-t p-3">
          {renderOpenReferencedTableLink(name, onNavigate)}
        </div>
      ) : null}
    </>
  );
};

const stopReferenceClick = (event: MouseEvent<HTMLButtonElement>) => {
  event.stopPropagation();
};

const ForeignKeyDataCell = ({
  cell,
  column,
  preview,
  renderOpenReferencedTableLink,
}: {
  cell: TableCell | undefined;
  column: TableResultColumn;
  preview: ForeignKeyReferencePreview;
  renderOpenReferencedTableLink?: RenderOpenReferencedTableLink | undefined;
}) => {
  const [open, setOpen] = useState(false);
  const [isAwaitingOpen, setIsAwaitingOpen] = useState(false);

  const hoverPrefetchTimerRef = useRef<
    ReturnType<typeof globalThis.setTimeout> | undefined
  >(undefined);

  const openIntentRef = useRef(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const formatted = formatTableCell(cell, column);

  const request = create(ReadRowsRequestSchema, {
    cellValueMode: CellValueMode.PREVIEW,
    filter: preview.requiredFilter,
    name: preview.reference.targetTableName,
    pageSize: 1,
    rowCountMode: RowCountMode.NONE,
  });

  const rowsQueryActions = useReadRowsQueryActions(request);

  const clearHoverPrefetchTimer = () => {
    if (hoverPrefetchTimerRef.current !== undefined) {
      globalThis.clearTimeout(hoverPrefetchTimerRef.current);

      hoverPrefetchTimerRef.current = undefined;
    }
  };

  const cancelOpenIntent = () => {
    openIntentRef.current += 1;

    setIsAwaitingOpen(false);
  };

  const finishOpenIntent = (intent: number) => {
    if (openIntentRef.current !== intent) {
      return;
    }

    setIsAwaitingOpen(false);

    setOpen(true);
  };

  const requestOpen = () => {
    const currentState = rowsQueryActions.getState();

    if (currentState?.status === "success") {
      setIsAwaitingOpen(false);

      setOpen(true);

      return;
    }

    const intent = openIntentRef.current + 1;

    openIntentRef.current = intent;

    setIsAwaitingOpen(true);

    const fetchPromise = rowsQueryActions.fetch();

    if (rowsQueryActions.getState()?.fetchStatus === "paused") {
      finishOpenIntent(intent);
    }

    const settleOpenIntent = async () => {
      try {
        await fetchPromise;
      } catch {
        finishOpenIntent(intent);

        return;
      }

      finishOpenIntent(intent);
    };

    settleOpenIntent().catch(() => {
      finishOpenIntent(intent);
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      requestOpen();

      return;
    }

    cancelOpenIntent();

    setOpen(false);
  };

  const scheduleReferencedRowPrefetch = () => {
    clearHoverPrefetchTimer();

    hoverPrefetchTimerRef.current = globalThis.setTimeout(() => {
      hoverPrefetchTimerRef.current = undefined;

      handleAsyncAction(rowsQueryActions.prefetch)();
    }, INTENT_PREFETCH_POLICY.delayMs);
  };

  const cancelPendingHoverPrefetch = () => {
    clearHoverPrefetchTimer();
  };

  const prefetchReferencedRowOnFocus = () => {
    clearHoverPrefetchTimer();

    handleAsyncAction(rowsQueryActions.prefetch)();
  };

  const cancelPendingOpenOnBlur = () => {
    clearHoverPrefetchTimer();

    if (!open) {
      cancelOpenIntent();
    }
  };

  const clearPendingHoverPrefetchOnUnmount =
    function clearPendingHoverPrefetchOnUnmount() {
      return () => {
        if (hoverPrefetchTimerRef.current !== undefined) {
          globalThis.clearTimeout(hoverPrefetchTimerRef.current);
        }
      };
    };

  useEffect(clearPendingHoverPrefetchOnUnmount, []);

  useEffect(() => {
    const cancelIfOutsideTrigger = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        triggerRef.current?.contains(event.target) === true
      ) {
        return;
      }

      openIntentRef.current += 1;

      setIsAwaitingOpen(false);
    };

    if (isAwaitingOpen) {
      document.addEventListener("pointerdown", cancelIfOutsideTrigger);
    }

    return () => {
      if (isAwaitingOpen) {
        document.removeEventListener("pointerdown", cancelIfOutsideTrigger);
      }
    };
  }, [isAwaitingOpen]);

  const restoreTriggerFocus = () => triggerRef.current;

  const closeReference = () => {
    setOpen(false);
  };

  return (
    <Popover onOpenChange={handleOpenChange} open={open}>
      <PopoverTrigger
        render={
          <ReferenceButton
            aria-busy={isAwaitingOpen || undefined}
            aria-label={`Open ${column.columnName} reference ${formatted.display}`}
            className="h-auto max-w-full justify-start"
            onBlur={cancelPendingOpenOnBlur}
            onClick={stopReferenceClick}
            onFocus={prefetchReferencedRowOnFocus}
            onPointerEnter={scheduleReferencedRowPrefetch}
            onPointerLeave={cancelPendingHoverPrefetch}
            presentation="reference-cell"
            ref={triggerRef}
            size="xs"
            title={`Open referenced row for ${column.columnName}`}
            type="button"
          />
        }
      >
        <span className="truncate">{formatted.display}</span>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[calc(100dvh-1rem)] w-[min(28rem,calc(100vw-1rem))] overflow-hidden"
        data-agent-hidden={true}
        finalFocus={restoreTriggerFocus}
        presentation="detail"
        sideOffset={6}
      >
        {open ? (
          <ForeignKeyReferenceContent
            onNavigate={closeReference}
            preview={preview}
            renderOpenReferencedTableLink={renderOpenReferencedTableLink}
            request={request}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
};

export { ForeignKeyDataCell };
