import { Funnel, Plus } from "lucide-react";
import { useEffect, useEffectEvent, useId, useReducer } from "react";
import { RulesEditor } from "@/components/data-grid/table-data-grid/filter/rules-editor";
import { DataGridPopoverContent } from "@/components/data-grid/table-data-grid/value/popover-content";
import { Button } from "@/components/ui/buttons/button";
import { Popover, PopoverTrigger } from "@/components/ui/overlays/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/overlays/tooltip";
import { Badge } from "@/components/ui/querylane/content/badge";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import {
  createFilterRule,
  MAX_FILTER_RULES,
} from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { isFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import {
  getInvalidFilterRules,
  isIncompleteFilterRule,
} from "@/features/data-explorer/table-data/filters/validation";
import { isNonEmptyString } from "@/lib/value-guards";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

const DEFAULT_FILTER_LOGIC: TableFilterLogic = "and";

interface FilterPopoverProps {
  columns: TableResultColumn[];
  logic: TableFilterLogic;
  onChange: (nextRules: TableFilterRule[], nextLogic: TableFilterLogic) => void;
  popoverBoundary?: HTMLElement | null | undefined;
  rules: TableFilterRule[];
  title?: string | undefined;
}

interface FilterPopoverState {
  applyRequested: boolean;
  draftLogic: TableFilterLogic;
  draftRules: TableFilterRule[];
  open: boolean;
}

const mergeFilterPopoverState = (
  state: FilterPopoverState,
  patch: Partial<FilterPopoverState>
) => ({ ...state, ...patch }) satisfies FilterPopoverState;

const FilterPopover = ({
  columns,
  logic,
  onChange,
  popoverBoundary,
  rules,
  title = "Filter rows",
}: FilterPopoverProps) => {
  const addFilterDisabledReasonId = useId();

  const [state, updateState] = useReducer(mergeFilterPopoverState, {
    applyRequested: false,
    draftLogic: DEFAULT_FILTER_LOGIC,
    draftRules: rules,
    open: false,
  });

  const { applyRequested, draftLogic, draftRules, open } = state;
  const selectedLogic = isFilterLogic(logic) ? logic : DEFAULT_FILTER_LOGIC;
  const canAdd = columns.length > 0 && draftRules.length < MAX_FILTER_RULES;

  const addFilterDisabledReason =
    columns.length === 0
      ? "No columns are available to filter."
      : `You can add up to ${MAX_FILTER_RULES} filter rules.`;

  const invalidMessages = new Map(
    getInvalidFilterRules(draftRules, columns).map((rule) => [
      rule.id,
      rule.message,
    ])
  );

  const resetDraftsFromCommitted = () => {
    const firstColumn = columns[0]?.columnName;

    updateState({
      draftLogic: selectedLogic,
      draftRules:
        rules.length > 0 || !isNonEmptyString(firstColumn)
          ? rules
          : [createFilterRule(firstColumn)],
      open: true,
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      resetDraftsFromCommitted();

      return;
    }

    updateState({ open: false });
  };

  const updateAt = (index: number, patch: Partial<TableFilterRule>) => {
    const next = [...draftRules];
    const current = next[index];

    if (!current) {
      return;
    }

    next[index] = { ...current, ...patch };

    updateState({ draftRules: next });
  };

  const removeAt = (index: number) => {
    const next = [...draftRules];

    next.splice(index, 1);

    updateState({ draftRules: next });
  };

  const addRule = () => {
    const firstColumn = columns[0]?.columnName;

    if (!isNonEmptyString(firstColumn)) {
      return;
    }

    updateState({
      draftRules: [...draftRules, createFilterRule(firstColumn, draftLogic)],
    });
  };

  const clearFilters = () => {
    const firstColumn = columns[0]?.columnName;

    updateState({
      draftLogic: DEFAULT_FILTER_LOGIC,
      draftRules: isNonEmptyString(firstColumn)
        ? [createFilterRule(firstColumn)]
        : [],
    });

    onChange([], DEFAULT_FILTER_LOGIC);
  };

  const applyRules = () => {
    const committedIds = new Set(rules.map((rule) => rule.id));

    const nextRules = draftRules.filter(
      (rule) => !isIncompleteFilterRule(rule) || committedIds.has(rule.id)
    );

    if (getInvalidFilterRules(nextRules, columns).length > 0) {
      return;
    }

    onChange(nextRules, draftLogic);

    updateState({ open: false });
  };

  const runRequestedApply = useEffectEvent(applyRules);

  useEffect(() => {
    if (!applyRequested) {
      return;
    }

    updateState({ applyRequested: false });

    runRequestedApply();
  }, [applyRequested]);

  const requestApply = () => {
    updateState({ applyRequested: true });
  };

  return (
    <Popover onOpenChange={handleOpenChange} open={open}>
      <PopoverTrigger
        render={
          <Button size="sm" type="button" variant="outline">
            <Funnel data-icon="inline-start" />
            Filter
            {rules.length > 0 ? (
              <Badge
                className="ml-0.5 h-4"
                presentation="count"
                variant="secondary"
              >
                {rules.length}
              </Badge>
            ) : null}
          </Button>
        }
      />
      <DataGridPopoverContent
        align="start"
        aria-label={title}
        className="@container/filter-popover w-[min(36rem,var(--available-width))] max-w-[calc(100vw-2rem)] gap-0 overflow-hidden p-0"
        collisionBoundary={popoverBoundary ?? undefined}
      >
        <div className="p-2">
          <RulesEditor
            columns={columns}
            invalidMessages={invalidMessages}
            logic={draftLogic}
            onApplyRequest={requestApply}
            onRemoveRule={removeAt}
            onUpdateRule={updateAt}
            rules={draftRules}
          />
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-2 py-1.5">
          {canAdd ? (
            <Button
              aria-label="Add filter"
              onClick={addRule}
              size="sm"
              type="button"
              variant="ghost"
            >
              <Plus data-icon="inline-start" />
              Add rule
            </Button>
          ) : (
            <>
              <Tooltip>
                <TooltipTrigger
                  render={<span className="inline-flex cursor-not-allowed" />}
                >
                  <Button
                    aria-describedby={addFilterDisabledReasonId}
                    aria-label="Add filter"
                    disabled={true}
                    onClick={addRule}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <Plus data-icon="inline-start" />
                    Add rule
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{addFilterDisabledReason}</TooltipContent>
              </Tooltip>
              <span className="sr-only" id={addFilterDisabledReasonId}>
                {addFilterDisabledReason}
              </span>
            </>
          )}
          <div className="flex items-center gap-1.5">
            {rules.length > 0 ? (
              <Button
                onClick={clearFilters}
                size="sm"
                type="button"
                variant="ghost"
              >
                Clear
              </Button>
            ) : null}
            <Button onClick={requestApply} size="sm" type="button">
              Apply
            </Button>
          </div>
        </div>
      </DataGridPopoverContent>
    </Popover>
  );
};

export { FilterPopover };
