import { X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { FilterTokenInput } from "@/components/data-grid/table-data-grid/filter/token-input";
import { SelectValue } from "@/components/form-controls/select-extensions";
import { SelectItem } from "@/components/ui/forms/select/options";
import { Select } from "@/components/ui/forms/select/select";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Input } from "@/components/ui/querylane/forms/input";
import { SelectContent } from "@/components/ui/querylane/forms/select/popup";
import { SelectTrigger } from "@/components/ui/querylane/forms/select/select";
import { getOperatorsForColumn } from "@/features/data-explorer/table-data/filters/column-operators";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import {
  FILTER_OPERATOR_META,
  isFilterOperator,
} from "@/features/data-explorer/table-data/filters/operators";
import { isNonEmptyString } from "@/lib/value-guards";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";
import { DataType } from "@/protogen/querylane/console/v1alpha1/table_pb";

interface FilterRowProps {
  columns: TableResultColumn[];
  invalidMessage?: string | undefined;
  onApplyRequest: () => void;
  onChange: (patch: Partial<TableFilterRule>) => void;
  onRemove: () => void;
  rule: TableFilterRule;
}

const FILTER_VALUE_DEBOUNCE_MS = 200;

const DATA_TYPE_PLACEHOLDERS: Partial<Record<DataType, string>> = {
  [DataType.DATE]: "2026-05-01",
  [DataType.FLOAT]: "100",
  [DataType.INTEGER]: "100",
  [DataType.JSON]: '{"tier":"enterprise"}',
  [DataType.TIME]: "13:30:00",
  [DataType.TIMESTAMP]: "2026-05-01 13:30",
  [DataType.UUID]: "1b4e28ba-2fa1-11d2-883f-0016d3cca427",
};

const getValuePlaceholder = (
  rule: TableFilterRule,
  column: TableResultColumn | undefined
) => {
  if (rule.operator === "like" || rule.operator === "ilike") {
    return "%@acme.com";
  }

  if (rule.operator === "match" || rule.operator === "imatch") {
    return "^support@";
  }

  if (rule.operator === "jsonContains") {
    return '{"tier":"enterprise"}';
  }

  const typePlaceholder = column
    ? DATA_TYPE_PLACEHOLDERS[column.dataType]
    : undefined;

  return typePlaceholder ?? "Value";
};

const useDebouncedRuleValue = (
  committedValue: string,
  commit: (next: string) => void,
  resetKey: string
) => {
  const [draft, setDraft] = useState(committedValue);
  const commitDraft = useEffectEvent(commit);

  const [previousState, setPreviousState] = useState(() => ({
    committedValue,
    resetKey,
  }));

  if (
    previousState.committedValue !== committedValue ||
    previousState.resetKey !== resetKey
  ) {
    setPreviousState({ committedValue, resetKey });

    setDraft(committedValue);
  }

  useEffect(() => {
    const timeoutId =
      draft === committedValue
        ? undefined
        : globalThis.window.setTimeout(() => {
            commitDraft(draft);
          }, FILTER_VALUE_DEBOUNCE_MS);

    return () => {
      globalThis.window.clearTimeout(timeoutId);
    };
  }, [committedValue, draft]);

  return [draft, setDraft] satisfies [string, (next: string) => void];
};

const BooleanValueSelect = ({
  onChange,
  value,
}: {
  onChange: (next: string) => void;
  value: string;
}) => {
  const changeBooleanValue = (next: string | null) => {
    if (isNonEmptyString(next)) {
      onChange(next);
    }
  };

  return (
    <Select onValueChange={changeBooleanValue} value={value}>
      <SelectTrigger
        aria-label="Filter value"
        className="col-start-1 w-full @lg/filter-popover:col-start-auto"
        size="sm"
      >
        <SelectValue placeholder="Select value" />
      </SelectTrigger>
      <SelectContent>
        {["true", "false"].map((candidate) => (
          <SelectItem key={candidate} label={candidate} value={candidate}>
            <span className="font-mono text-xs">{candidate}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const FilterRow = ({
  columns,
  invalidMessage,
  onApplyRequest,
  onChange,
  onRemove,
  rule,
}: FilterRowProps) => {
  const messageId = useId();

  const column = columns.find(
    (candidate) => candidate.columnName === rule.column
  );

  const operatorMeta = FILTER_OPERATOR_META[rule.operator];
  const operators = getOperatorsForColumn(column);

  const operatorItems = operators.map((operator) => ({
    label: FILTER_OPERATOR_META[operator].label,
    value: operator,
  }));

  const valueResetKey = `${rule.column}\u0000${rule.operator}\u0000value`;
  const value2ResetKey = `${rule.column}\u0000${rule.operator}\u0000value2`;

  const [draftValue, setDraftValue] = useDebouncedRuleValue(
    rule.value,
    (next) => {
      onChange({ value: next });
    },
    valueResetKey
  );

  const [draftValue2, setDraftValue2] = useDebouncedRuleValue(
    rule.value2 ?? "",
    (next) => {
      onChange({ value2: next });
    },
    value2ResetKey
  );

  const invalidInputProps = isNonEmptyString(invalidMessage)
    ? ({ "aria-describedby": messageId, "aria-invalid": true } as const)
    : {};

  const changeColumn = (nextColumn: string | null) => {
    if (!isNonEmptyString(nextColumn)) {
      return;
    }

    const nextMeta = columns.find(
      (candidate) => candidate.columnName === nextColumn
    );

    const nextOperators = getOperatorsForColumn(nextMeta);

    const [defaultOperator = "eq"] = nextOperators;

    const operator = nextOperators.includes(rule.operator)
      ? rule.operator
      : defaultOperator;

    onChange({ column: nextColumn, operator, value: "", value2: undefined });
  };

  const changeOperator = (nextOperator: string | null) => {
    if (!(isNonEmptyString(nextOperator) && isFilterOperator(nextOperator))) {
      return;
    }

    onChange({
      operator: nextOperator,
      value: "",
      value2: undefined,
    });
  };

  const commitValueDraft = () => {
    if (draftValue !== rule.value) {
      onChange({ value: draftValue });
    }
  };

  const commitValue2Draft = () => {
    if (draftValue2 !== (rule.value2 ?? "")) {
      onChange({ value2: draftValue2 });
    }
  };

  const applyOnEnter = (
    event: React.KeyboardEvent<HTMLInputElement>,
    commitDraft: () => void
  ) => {
    if (event.key !== "Enter") {
      return;
    }

    commitDraft();

    onApplyRequest();
  };

  const renderValueEditor = () => {
    if (operatorMeta.valueCount === "list") {
      const applyTokenValue = (value: string) => {
        setDraftValue(value);

        onChange({ value });

        onApplyRequest();
      };

      return (
        <FilterTokenInput
          key={valueResetKey}
          onApply={applyTokenValue}
          onBlur={commitValueDraft}
          onChange={setDraftValue}
          value={draftValue}
          {...invalidInputProps}
        />
      );
    }

    if (operatorMeta.valueCount === 0) {
      return (
        <div className="col-start-1 flex h-8 items-center rounded-md border border-dashed px-2 text-xs text-muted-foreground @lg/filter-popover:col-start-auto">
          No value needed
        </div>
      );
    }

    if (
      column?.dataType === DataType.BOOLEAN &&
      operatorMeta.valueCount === 1
    ) {
      const changeBooleanDraft = (next: string) => {
        onChange({ value: next });
      };

      return (
        <BooleanValueSelect onChange={changeBooleanDraft} value={rule.value} />
      );
    }

    const handleValueKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      applyOnEnter(event, commitValueDraft);
    };

    const handleUpperValueKeyDown = (
      event: KeyboardEvent<HTMLInputElement>
    ) => {
      applyOnEnter(event, commitValue2Draft);
    };

    return (
      <div
        className="col-start-1 grid min-w-0 grid-cols-1 gap-1.5 data-[range=true]:grid-cols-2 @lg/filter-popover:col-start-auto"
        data-range={operatorMeta.valueCount === 2}
      >
        <Input
          aria-label="Filter value"
          className="h-8 min-w-0"
          onBlur={commitValueDraft}
          onKeyDown={handleValueKeyDown}
          onValueChange={setDraftValue}
          placeholder={getValuePlaceholder(rule, column)}
          presentation="identifier"
          value={draftValue}
          {...invalidInputProps}
        />
        {operatorMeta.valueCount === 2 ? (
          <Input
            aria-label="Filter end value"
            className="h-8 min-w-0"
            onBlur={commitValue2Draft}
            onKeyDown={handleUpperValueKeyDown}
            onValueChange={setDraftValue2}
            placeholder="And"
            presentation="identifier"
            value={draftValue2}
            {...invalidInputProps}
          />
        ) : null}
      </div>
    );
  };

  const toggleNegated = () => {
    onChange({ negated: !(rule.negated === true) });
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-1.5 @lg/filter-popover:grid-cols-[minmax(6rem,1fr)_14rem_minmax(7.5rem,1fr)_2rem]">
        <Select onValueChange={changeColumn} value={rule.column}>
          <SelectTrigger
            aria-label="Filter column"
            className="col-span-2 w-full @lg/filter-popover:col-span-1"
            presentation="identifier"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="min-w-72">
            {columns.map((candidate) => (
              <SelectItem
                key={candidate.columnName}
                label={candidate.columnName}
                value={candidate.columnName}
              >
                <span className="flex w-full min-w-0 items-center justify-between gap-3">
                  <span
                    className="min-w-0 truncate font-mono text-xs"
                    title={candidate.columnName}
                  >
                    {candidate.columnName}
                  </span>
                  <span className="max-w-[45%] shrink-0 truncate font-mono text-xs text-muted-foreground uppercase">
                    {candidate.rawType}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div
          className="col-span-2 flex min-w-0 items-center gap-1 data-[list=true]:col-span-1 @lg/filter-popover:col-span-1 @lg/filter-popover:data-[list=true]:col-span-2"
          data-list={operatorMeta.valueCount === "list"}
        >
          <Button
            aria-label="Negate filter"
            aria-pressed={rule.negated ?? false}
            className="h-8"
            onClick={toggleNegated}
            presentation="compact"
            type="button"
            variant={rule.negated === true ? "secondary" : "outline"}
          >
            NOT
          </Button>
          <Select
            items={operatorItems}
            onValueChange={changeOperator}
            value={rule.operator}
          >
            <SelectTrigger
              aria-label="Filter operator"
              className="min-w-0 flex-1"
              size="sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="min-w-72">
              {operators.map((operator) => (
                <SelectItem
                  key={operator}
                  label={FILTER_OPERATOR_META[operator].displayLabel}
                  value={operator}
                >
                  {FILTER_OPERATOR_META[operator].displayLabel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {renderValueEditor()}

        <Button
          aria-label="Remove filter"
          className="data-[list=true]:col-end-[-1] data-[list=true]:row-start-2 @lg/filter-popover:data-[list=true]:row-start-1"
          data-list={operatorMeta.valueCount === "list"}
          onClick={onRemove}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <X />
        </Button>
      </div>
      {isNonEmptyString(invalidMessage) ? (
        <p className="pl-1 text-xs text-destructive" id={messageId}>
          {invalidMessage}
        </p>
      ) : null}
    </div>
  );
};

export { FilterRow };
