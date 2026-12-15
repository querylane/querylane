import type { ChangeDetails } from "@ui-sdk/core";
import { parseNumber } from "@ui-sdk/core/number";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { FocusEvent, KeyboardEvent } from "react";
import { RecordField } from "@/components/data-grid/table-data-grid/record/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/querylane/forms/input-group";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/querylane/overlays/sheet/layout";
import {
  Sheet,
  SheetContent,
} from "@/components/ui/querylane/overlays/sheet/sheet";
import { formatCellForClipboard } from "@/features/data-explorer/table-data/export/cell-value";
import type { QualifiedTableName } from "@/lib/resources/parse";
import type {
  TableCell,
  TableResultColumn,
} from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const DIGITS_PATTERN = /^\p{Decimal_Number}*$/u;

const clampRowNumber = (rowNumber: number, rowCount: number) => {
  const maxRowNumber = Math.max(rowCount, 1);

  return Math.min(Math.max(rowNumber, 1), maxRowNumber);
};

const validateRowNumberDraft = (
  value: string,
  details: ChangeDetails<"input-change" | "none">
) => {
  if (!DIGITS_PATTERN.test(value)) {
    details.cancel();
  }
};

const RowNumberNavigator = ({
  hasNext,
  hasPrev,
  onNext,
  onPrev,
  onRowIndexChange,
  rowCount,
  rowIndex,
}: {
  hasNext: boolean;
  hasPrev: boolean;
  onNext: () => void;
  onPrev: () => void;
  onRowIndexChange: (nextRowIndex: number) => void;
  rowCount: number;
  rowIndex: number;
}) => {
  const currentRowNumber = String(rowIndex + 1);

  const commitRowNumber = (rowNumber: number) => {
    const nextRowNumber = clampRowNumber(rowNumber, rowCount);
    const nextRowIndex = nextRowNumber - 1;

    if (nextRowIndex !== rowIndex) {
      onRowIndexChange(nextRowIndex);
    }

    return nextRowNumber;
  };

  const commitDraftRowNumber = (input: HTMLInputElement) => {
    const locale = input.ownerDocument.defaultView?.navigator.language;

    const parsed = DIGITS_PATTERN.test(input.value)
      ? parseNumber(input.value, locale)
      : null;

    if (parsed === null || !Number.isSafeInteger(parsed)) {
      input.value = currentRowNumber;

      return;
    }

    const nextRowNumber = commitRowNumber(parsed);

    input.value = String(nextRowNumber);
  };

  const handleRowNumberKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();

    commitDraftRowNumber(event.currentTarget);
  };

  const commitRowNumberOnBlur = (event: FocusEvent<HTMLInputElement>) => {
    commitDraftRowNumber(event.currentTarget);
  };

  return (
    <InputGroup
      aria-label="Row navigation"
      className="h-8 w-fit shrink-0"
      data-disabled={rowCount <= 1}
    >
      <InputGroupAddon align="inline-start">
        <InputGroupButton
          aria-label="Previous row"
          disabled={!hasPrev}
          onClick={onPrev}
          size="icon-xs"
          title="Previous row"
        >
          <ChevronUp />
        </InputGroupButton>
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Row number"
        className="h-8 w-10 text-center"
        defaultValue={currentRowNumber}
        disabled={rowCount <= 1}
        inputMode="numeric"
        key={currentRowNumber}
        onBlur={commitRowNumberOnBlur}
        onKeyDown={handleRowNumberKeyDown}
        onValueChange={validateRowNumberDraft}
        presentation="identifier"
        type="text"
      />
      <InputGroupAddon align="inline-end" presentation="compact">
        <InputGroupText presentation="identifier">
          of {rowCount.toLocaleString()}
        </InputGroupText>
        <InputGroupButton
          aria-label="Next row"
          disabled={!hasNext}
          onClick={onNext}
          size="icon-xs"
          title="Next row"
        >
          <ChevronDown />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
};

interface RecordDetailDrawerProps {
  columns: TableResultColumn[];
  hasNext: boolean;
  hasPrev: boolean;
  name: string;
  onNext: () => void;
  onOpenChange: (open: boolean) => void;
  onPrev: () => void;
  onRowIndexChange: (nextRowIndex: number) => void;
  open: boolean;
  pkColumnSet: Set<string>;
  rowCells: Map<string, TableCell | undefined>;
  rowCount: number;
  rowIndex: number;
  tableName: QualifiedTableName;
  /** Heading override; defaults to `schema.table`. */
  title?: string | undefined;
}

const RecordDetailDrawer = ({
  columns,
  hasNext,
  hasPrev,
  name,
  onNext,
  onOpenChange,
  onPrev,
  onRowIndexChange,
  open,
  rowCount,
  pkColumnSet,
  rowCells,
  rowIndex,
  tableName,
  title,
}: RecordDetailDrawerProps) => {
  const primaryKeyValues: string[] = [];

  for (const column of columns) {
    if (!pkColumnSet.has(column.columnName)) {
      continue;
    }

    const value = formatCellForClipboard(rowCells.get(column.columnName));

    if (value !== "") {
      primaryKeyValues.push(value);
    }
  }

  const pkIdentifier = primaryKeyValues.join("-");

  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent
        className="flex flex-col"
        data-agent-hidden={true}
        presentation="detail"
        side="right"
        width="detail"
      >
        <SheetHeader presentation="record-drawer">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <SheetTitle className="min-w-0 break-all" presentation="record">
              {title ?? `${tableName.schema}.${tableName.table}`}
            </SheetTitle>
            <RowNumberNavigator
              hasNext={hasNext}
              hasPrev={hasPrev}
              onNext={onNext}
              onPrev={onPrev}
              onRowIndexChange={onRowIndexChange}
              rowCount={rowCount}
              rowIndex={rowIndex}
            />
          </div>
          <SheetDescription className="sr-only">
            Row {rowIndex + 1} of {rowCount.toLocaleString()}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-auto px-5 py-4">
          <div className="space-y-3.5">
            {columns.map((column) => (
              <RecordField
                cell={rowCells.get(column.columnName)}
                column={column}
                isPrimaryKey={pkColumnSet.has(column.columnName)}
                key={column.columnName}
                rowIdentifier={pkIdentifier === "" ? undefined : pkIdentifier}
                tableName={name}
              />
            ))}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export { RecordDetailDrawer };
