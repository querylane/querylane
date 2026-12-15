import { create } from "@bufbuild/protobuf";
import type { Transport } from "@connectrpc/connect";
import { createClient } from "@connectrpc/connect";
import type { ChunkedExportPayload } from "@/features/data-explorer/table-data/export/chunked";
import { createChunkedExportBuilder } from "@/features/data-explorer/table-data/export/chunked";
import type { SelectedRow } from "@/features/data-explorer/table-data/export/columns";
import type {
  ExportFileDetails,
  ExportFormat,
} from "@/features/data-explorer/table-data/export/file-details";
import { getExportFileDetails } from "@/features/data-explorer/table-data/export/file-details";
import { assertNever } from "@/lib/assert-never";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  ReadRowsRequest,
  StreamRowsResponse,
  TableResultColumn,
  TableResultRow,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import {
  CellValueMode,
  StreamRowsRequestSchema,
  TableDataService,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const STREAM_ROWS_EXPORT_BATCH_SIZE = 1000;

type ChunkedExportBuilder = ReturnType<typeof createChunkedExportBuilder>;

interface StreamRowsExportPayloadArgs {
  exportFormat: ExportFormat;
  fileSink?: ExportFileSink | undefined;
  onProgress?: ((progress: StreamRowsExportProgress) => void) | undefined;
  resourceName: string;
  stream: AsyncIterable<StreamRowsResponse>;
}

interface StreamRowsExportPayloadResult {
  payload: ChunkedExportPayload;
  rowCount: bigint;
  savedToFile: boolean;
  truncated: boolean;
}

interface StreamRowsExportProgress {
  rowCount: bigint;
  truncated: boolean;
}

interface ExportFileSink {
  abort?: (() => Promise<void> | void) | undefined;
  close: () => Promise<void> | void;
  write: (chunks: readonly BlobPart[]) => Promise<void> | void;
}

interface FileSystemWritableFileStreamLike {
  abort?: (() => Promise<void>) | undefined;
  close: () => Promise<void>;
  write: (data: BlobPart) => Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
}

declare global {
  interface Window {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: {
        accept: Record<string, string[]>;
        description: string;
      }[];
    }) => Promise<FileSystemFileHandleLike>;
  }
}

const buildStreamRowsExportRequest = (request: ReadRowsRequest) =>
  create(StreamRowsRequestSchema, {
    batchSize: STREAM_ROWS_EXPORT_BATCH_SIZE,
    cellValueMode: CellValueMode.FULL,
    ...(request.filter ? { filter: request.filter } : {}),
    name: request.name,
    orderBy: [...request.orderBy],
    selectedColumns: [...request.selectedColumns],
  });

const rowToSelectedRow = (row: TableResultRow, columns: TableResultColumn[]) =>
  ({
    cells: new Map(
      columns.map((column, index) => [column.columnName, row.values[index]])
    ),
  }) satisfies SelectedRow;

const buildStreamRowsExportPayload = async (
  args: StreamRowsExportPayloadArgs
) => {
  try {
    return await buildStreamRowsExportPayloadUnsafe(args);
  } catch (error) {
    await abortFileSink(args.fileSink);

    throw error;
  }
};

const abortFileSink = async (fileSink: ExportFileSink | undefined) => {
  try {
    await fileSink?.abort?.();

    return true;
  } catch {
    return false;
  }
};

const writeFileChunks = async (
  fileSink: ExportFileSink | undefined,
  chunks: readonly BlobPart[]
) => {
  if (!(fileSink && chunks.length > 0)) {
    return;
  }

  await fileSink.write(chunks);
};

const writeDrainedFileChunks = async (
  fileSink: ExportFileSink | undefined,
  builder: ChunkedExportBuilder
) => {
  if (!fileSink) {
    return;
  }

  await writeFileChunks(fileSink, builder.drainChunks());
};

interface StreamExportState {
  builder: ChunkedExportBuilder | undefined;
  columns: TableResultColumn[] | undefined;
  rowCount: bigint;
  streamedRowCount: bigint;
  truncated: boolean;
}

const processStreamRowsResponse = async ({
  exportFormat,
  fileSink,
  onProgress,
  resourceName,
  response,
  state,
}: Omit<StreamRowsExportPayloadArgs, "stream"> & {
  response: StreamRowsResponse;
  state: StreamExportState;
}) => {
  switch (response.event.case) {
    case "metadata": {
      state.columns = response.event.value.columns;

      state.builder = createChunkedExportBuilder(
        exportFormat,
        state.columns,
        resourceName
      );

      await writeDrainedFileChunks(fileSink, state.builder);

      break;
    }
    case "batch": {
      const { builder, columns } = state;

      if (!(columns && builder)) {
        throw new Error("StreamRows batch arrived before metadata");
      }

      const selectedRows = response.event.value.rows.map((row) =>
        rowToSelectedRow(row, columns)
      );

      builder.addRows(selectedRows);

      await writeDrainedFileChunks(fileSink, builder);

      state.streamedRowCount += BigInt(selectedRows.length);

      onProgress?.({ rowCount: state.streamedRowCount, truncated: false });

      break;
    }
    case "stats": {
      state.rowCount = response.event.value.rowCount;
      state.truncated = response.event.value.truncated;

      onProgress?.({ rowCount: state.rowCount, truncated: state.truncated });

      break;
    }
    case undefined: {
      break;
    }
    default: {
      assertNever(response.event);
    }
  }
};

const buildStreamRowsExportPayloadUnsafe = async ({
  exportFormat,
  fileSink,
  onProgress,
  resourceName,
  stream,
}: StreamRowsExportPayloadArgs) => {
  const state: StreamExportState = {
    builder: undefined,
    columns: undefined,
    rowCount: 0n,
    streamedRowCount: 0n,
    truncated: false,
  };

  for await (const response of stream) {
    await processStreamRowsResponse({
      exportFormat,
      fileSink,
      onProgress,
      resourceName,
      response,
      state,
    });
  }

  if (!state.columns) {
    throw new Error("StreamRows did not emit metadata");
  }

  if (!state.builder) {
    throw new Error("StreamRows did not prepare an export writer");
  }

  const result = state.builder.finish();

  if (!result.ok) {
    throw new Error(
      `Cannot export streamed rows because ${result.truncatedRowCount.toLocaleString()} rows contain truncated values`
    );
  }

  if (fileSink) {
    await writeFileChunks(fileSink, result.payload.contents);

    await fileSink.close();

    return {
      payload: { ...result.payload, contents: [] },
      rowCount: state.rowCount,
      savedToFile: true,
      truncated: state.truncated,
    } satisfies StreamRowsExportPayloadResult;
  }

  return {
    payload: result.payload,
    rowCount: state.rowCount,
    savedToFile: false,
    truncated: state.truncated,
  } satisfies StreamRowsExportPayloadResult;
};

const browserFilePicker = (scope: {
  window?: Pick<Window, "showSaveFilePicker"> | undefined;
}) => scope.window?.showSaveFilePicker;

const createBrowserFileSink = async (details: ExportFileDetails) => {
  const pickFile = browserFilePicker(globalThis);

  return typeof pickFile === "function"
    ? await openBrowserFileSink(pickFile, details)
    : undefined;
};

const openBrowserFileSink = async (
  pickFile: NonNullable<Window["showSaveFilePicker"]>,
  details: ExportFileDetails
) => {
  const [acceptMimeType] = details.mimeType.split(";");

  const handle = await pickFile({
    suggestedName: details.filename,
    types: [
      {
        accept: {
          [isNonEmptyString(acceptMimeType?.trim())
            ? acceptMimeType?.trim()
            : "application/octet-stream"]: details.extensions,
        },
        description: "Querylane export",
      },
    ],
  });

  const writable = await handle.createWritable();

  const writeChunks = async (chunks: readonly BlobPart[], index = 0) => {
    const chunk = chunks[index];

    if (chunk === undefined) {
      return;
    }

    await writable.write(chunk);

    await writeChunks(chunks, index + 1);
  };

  return {
    abort: async () => {
      await writable.abort?.();
    },
    close: async () => {
      await writable.close();
    },
    write: writeChunks,
  } satisfies ExportFileSink | undefined;
};

const exportStreamRows = async ({
  exportFormat,
  onProgress,
  request,
  signal,
  transport,
}: {
  exportFormat: ExportFormat;
  onProgress?: ((progress: StreamRowsExportProgress) => void) | undefined;
  request: ReadRowsRequest;
  signal?: AbortSignal | undefined;
  transport: Transport;
}) => {
  const streamRequest = buildStreamRowsExportRequest(request);

  const fileSink = await createBrowserFileSink(
    getExportFileDetails(exportFormat, streamRequest.name)
  );

  const callOptions = signal ? { signal, timeoutMs: 0 } : { timeoutMs: 0 };

  const stream = createClient(TableDataService, transport).streamRows(
    streamRequest,
    callOptions
  );

  return await buildStreamRowsExportPayload({
    exportFormat,
    fileSink,
    onProgress,
    resourceName: streamRequest.name,
    stream,
  });
};

export type { StreamRowsExportPayloadResult, StreamRowsExportProgress };

export { exportStreamRows };
