import { create } from "@bufbuild/protobuf";
import { toast } from "@ui-sdk/react/toast";
import { cn } from "cn";
import { Check, Copy, Download, Expand, KeyRound, Minus } from "lucide-react";
import { useState } from "react";
import {
  writeClipboard,
  writeClipboardDeferred,
} from "@/components/data-grid/table-data-grid/cell/clipboard";
import type { ResolvedCell } from "@/components/data-grid/table-data-grid/record/field-state";
import {
  buildByteaDownloadFilename,
  resolveEffectiveCell,
} from "@/components/data-grid/table-data-grid/record/field-state";
import { Button } from "@/components/ui/querylane/buttons/button";
import { formatCellForClipboard } from "@/features/data-explorer/table-data/export/cell-value";
import {
  cellNeedsFullValue,
  READ_CELL_MAX_BYTES,
} from "@/features/data-explorer/table-data/full-cell-resolver";
import {
  keyPostgresArrayItems,
  parsePostgresArrayLiteral,
} from "@/features/data-explorer/table-data/postgres-array";
import type { FormattedCell } from "@/features/data-explorer/table-data/table-value-format";
import { formatTableCell } from "@/features/data-explorer/table-data/table-value-format";
import { useReadCellValueMutation } from "@/hooks/api/table-data/cell";
import { observeTask } from "@/lib/background-task";
import { downloadBlob } from "@/lib/download-blob";
import { parseTableQualifiedName } from "@/lib/resources/parse";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { ReadCellValueRequestSchema } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";

const JSON_PRETTY_PARSE_MAX_LENGTH = 100_000;

interface RecordFieldProps {
  cell: TableCell | undefined;
  column: TableResultColumn;
  isPrimaryKey: boolean;
  rowIdentifier?: string | undefined;
  tableName: string;
}

const useRecordValue = ({
  cell,
  column,
  rowIdentifier,
  tableName,
}: Omit<RecordFieldProps, "isPrimaryKey">) => {
  const [resolved, setResolved] = useState<ResolvedCell | undefined>(undefined);
  const fullValueMutation = useReadCellValueMutation();
  const effectiveCell = resolveEffectiveCell(cell, resolved);
  const formatted = formatTableCell(effectiveCell, column);

  const needsFullValue = cellNeedsFullValue(effectiveCell);
  const token = cell?.fullValueToken ?? "";
  const canFetch = needsFullValue && token !== "";
  const canExpand = canFetch && effectiveCell === cell;
  const previewOnly = needsFullValue && !canFetch;

  const isEmptyString = formatted.kind === "text" && formatted.display === "";
  const canCopy = !(formatted.isNull || isEmptyString);

  const fetchFullCell = async () => {
    if (!canFetch) {
      throw new Error("Only a preview of this value is available");
    }

    const response = await fullValueMutation.mutateAsync(
      create(ReadCellValueRequestSchema, {
        fullValueToken: token,
        maxBytes: READ_CELL_MAX_BYTES,
        name: tableName,
      })
    );

    const full = response.value;

    if (!full || full.truncated) {
      throw new Error("Value exceeds the maximum fetchable size");
    }

    setResolved({ cell: full, fullValueToken: token });

    return full;
  };

  const handleCopy = () => {
    if (!canCopy || previewOnly) {
      return;
    }

    if (canFetch) {
      writeClipboardDeferred(async () =>
        formatCellForClipboard(await fetchFullCell())
      );

      return;
    }

    writeClipboard(formatCellForClipboard(effectiveCell));
  };

  const handleDownload = () => {
    if (!effectiveCell || previewOnly) {
      return;
    }

    const downloadFullValue = async () => {
      const full = canFetch ? await fetchFullCell() : effectiveCell;

      const kind = full.value?.kind;

      if (full.truncated || kind?.case !== "bytesValue") {
        throw new Error("The complete binary value is unavailable");
      }

      const filename = buildByteaDownloadFilename({
        columnName: column.columnName,
        rowIdentifier,
        table: parseTableQualifiedName(tableName).table,
      });

      downloadBlob(
        filename,
        new Uint8Array(kind.value),
        "application/octet-stream"
      );
    };

    observeTask(downloadFullValue(), () => {
      toast.error("Couldn't download the value");
    });
  };

  const handleLoadFullValue = () => {
    if (!canExpand) {
      return;
    }

    fullValueMutation.mutate(
      create(ReadCellValueRequestSchema, {
        fullValueToken: token,
        name: tableName,
      }),
      {
        onSuccess: (response) => {
          if (response.value) {
            setResolved({
              cell: response.value,
              fullValueToken: token,
            });
          }
        },
      }
    );
  };

  return {
    canCopy,
    canExpand,
    failed: fullValueMutation.isError,
    formatted,
    handleCopy,
    handleDownload,
    handleLoadFullValue,
    partial: canFetch && !canExpand,
    pending: fullValueMutation.isPending,
    previewOnly,
  };
};

const RecordField = (props: RecordFieldProps) => {
  const { column, isPrimaryKey } = props;

  const {
    canCopy,
    canExpand,
    failed,
    formatted,
    handleCopy,
    handleDownload,
    handleLoadFullValue,
    partial,
    pending,
    previewOnly,
  } = useRecordValue(props);

  const canDownload = column.dataType === DataType.BINARY && !formatted.isNull;
  const actionsDisabled = previewOnly || pending;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="min-w-0 font-mono text-xs font-medium break-all text-foreground">
          {column.columnName}
        </span>
        {isPrimaryKey ? (
          <span className="text-warning-600 dark:text-warning-400">
            <KeyRound
              aria-hidden={true}
              className="mr-0.5 inline size-3 align-[-0.15em]"
            />
            <span className="font-medium tracking-wide text-(length:--text-micro) uppercase">
              PK
            </span>
          </span>
        ) : null}
        <span className="font-mono tracking-wide text-(length:--text-micro) text-muted-foreground uppercase">
          {column.rawType}
        </span>
        {column.isNullable ? (
          <span className="tracking-wide text-(length:--text-micro) text-muted-foreground uppercase">
            nullable
          </span>
        ) : (
          <span className="tracking-wide text-(length:--text-micro) text-muted-foreground uppercase">
            not null
          </span>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_2rem] items-start gap-1">
        <div
          className="flex min-h-8 min-w-0 items-center overflow-hidden rounded-md border bg-muted/30 px-2.5 py-1"
          data-querylane-slot="record-field-value"
        >
          <RecordFieldValue formatted={formatted} />
        </div>
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          {canExpand ? (
            <Button
              aria-label={`Load full value for ${column.columnName}`}
              className="shrink-0"
              disabled={pending}
              onClick={handleLoadFullValue}
              presentation="muted"
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <Expand />
            </Button>
          ) : null}
          {canCopy ? (
            <Button
              aria-label={`Copy ${column.columnName}`}
              className="shrink-0"
              disabled={actionsDisabled}
              onClick={handleCopy}
              presentation="muted"
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <Copy />
            </Button>
          ) : null}
          {canDownload ? (
            <Button
              aria-label={`Download ${column.columnName}`}
              className="shrink-0"
              disabled={actionsDisabled}
              onClick={handleDownload}
              presentation="muted"
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <Download />
            </Button>
          ) : null}
        </div>
      </div>
      {partial ? (
        <p className="text-xs text-muted-foreground">
          Preview only. The value is too large to display in full.
        </p>
      ) : null}
      {previewOnly ? (
        <p className="text-xs text-muted-foreground">
          Preview only. The full value isn&apos;t available.
        </p>
      ) : null}
      {failed ? (
        <p className="text-xs text-destructive-foreground/80">
          Failed to load full value
        </p>
      ) : null}
    </div>
  );
};

const RecordFieldValue = ({ formatted }: { formatted: FormattedCell }) => {
  if (formatted.kind === "text" && formatted.display === "") {
    return <span className="text-xs text-muted-foreground">Empty string</span>;
  }

  if (formatted.isNull) {
    return (
      <span className="text-muted-foreground italic">{formatted.display}</span>
    );
  }

  switch (formatted.kind) {
    case "bool": {
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs">
          {formatted.display === "true" ? (
            <Check
              aria-hidden={true}
              className="size-3 text-positive-500 dark:text-positive-400"
            />
          ) : (
            <Minus
              aria-hidden={true}
              className="size-3 text-muted-foreground"
            />
          )}
          {formatted.display}
        </span>
      );
    }
    case "number": {
      return (
        <span className="font-mono text-xs tabular-nums">
          {formatted.display}
        </span>
      );
    }
    case "timestamp":
    case "date": {
      return (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="font-mono text-xs tabular-nums">
            {formatted.display}
          </span>
        </span>
      );
    }
    case "array": {
      return <ArrayValue raw={formatted.display} />;
    }
    case "json": {
      return <JsonValue raw={formatted.display} />;
    }
    case "bytes": {
      return (
        <span className="font-mono text-xs text-muted-foreground">
          {formatted.display}
        </span>
      );
    }

    case "null":
    case "text": {
      return (
        <pre
          className={cn(
            "max-h-96 w-full overflow-auto break-all whitespace-pre-wrap",
            "font-mono text-xs"
          )}
        >
          {formatted.display}
        </pre>
      );
    }
    default: {
      return (
        <span className="font-mono text-xs wrap-break-word">
          {formatted.display}
        </span>
      );
    }
  }
};

const ArrayValue = ({ raw }: { raw: string }) => {
  const parsed = parsePostgresArrayLiteral(raw);

  if (!parsed.ok) {
    return (
      <pre
        className={cn(
          "max-h-96 w-full overflow-auto break-all whitespace-pre-wrap",
          "font-mono text-xs text-reference-700 dark:text-reference-300"
        )}
      >
        {raw}
      </pre>
    );
  }

  const count = parsed.items.length;
  const keyedItems = keyPostgresArrayItems(parsed.items);

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="rounded-full border border-reference-500/25 bg-reference-500/10 px-1.5 py-0.5 text-xs leading-none font-medium text-reference-700 dark:text-reference-300">
          {count.toLocaleString()} {count === 1 ? "item" : "items"}
        </span>
      </div>
      {count === 0 ? (
        <span className="text-xs text-muted-foreground">Empty array</span>
      ) : (
        <ol className="max-h-96 w-full overflow-auto rounded-md border bg-background/60">
          {keyedItems.map(({ item, key, position }) => (
            <li
              className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 border-b px-2.5 py-2 last:border-b-0"
              key={key}
            >
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {position}
              </span>
              {item.isNull ? (
                <span className="text-xs text-muted-foreground italic">
                  SQL NULL
                </span>
              ) : (
                <code className="font-mono text-xs break-all text-reference-700 dark:text-reference-300">
                  {item.display}
                </code>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

const JsonValue = ({ raw }: { raw: string }) => {
  let pretty = raw;

  if (raw.length <= JSON_PRETTY_PARSE_MAX_LENGTH) {
    try {
      pretty = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      pretty = raw;
    }
  }

  return (
    <pre
      className={cn(
        "max-h-96 w-full overflow-auto break-all whitespace-pre-wrap",
        "font-mono text-xs text-permission-600",
        "dark:text-permission-400"
      )}
    >
      {pretty}
    </pre>
  );
};

export { RecordField };
