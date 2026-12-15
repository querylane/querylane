import { FilterRow } from "@/components/data-grid/table-data-grid/filter/row";
import { Button } from "@/components/ui/querylane/buttons/button";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import type { TableResultColumn } from "@/protogen/querylane/console/v1alpha1/table_data_pb";

interface RulesEditorProps {
  columns: TableResultColumn[];
  invalidMessages: ReadonlyMap<string, string>;
  logic: TableFilterLogic;
  onApplyRequest: () => void;
  onRemoveRule: (index: number) => void;
  onUpdateRule: (index: number, patch: Partial<TableFilterRule>) => void;
  rules: TableFilterRule[];
}

const RulesEditor = ({
  columns,
  invalidMessages,
  logic,
  onApplyRequest,
  onRemoveRule,
  onUpdateRule,
  rules,
}: RulesEditorProps) => {
  if (rules.length === 0) {
    return (
      <p className="px-1 py-0.5 text-xs text-muted-foreground">
        No columns are available to filter.
      </p>
    );
  }

  return (
    <ul className="-m-1 flex max-h-[min(48vh,22rem)] flex-col gap-1.5 overflow-auto p-1">
      {rules.map((rule, index) => {
        const toggleRuleLogic = () => {
          const ruleLogic = rule.logic ?? logic;

          onUpdateRule(index, {
            logic: ruleLogic === "and" ? "or" : "and",
          });
        };

        const updateRule = (patch: Partial<TableFilterRule>) => {
          onUpdateRule(index, patch);
        };

        const removeRule = () => {
          onRemoveRule(index);
        };

        return (
          <li
            className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-1.5"
            key={rule.id}
          >
            {index === 0 ? (
              <span className="pt-2 pr-1 text-right text-xs text-muted-foreground">
                where
              </span>
            ) : (
              <Button
                aria-label={`Filter rule ${index + 1} logic`}
                className="mt-1 h-6 w-full"
                onClick={toggleRuleLogic}
                presentation="filter-rule"
                size="xs"
                type="button"
                variant="outline"
              >
                {(rule.logic ?? logic).toUpperCase()}
              </Button>
            )}
            <FilterRow
              columns={columns}
              invalidMessage={invalidMessages.get(rule.id)}
              onApplyRequest={onApplyRequest}
              onChange={updateRule}
              onRemove={removeRule}
              rule={rule}
            />
          </li>
        );
      })}
    </ul>
  );
};

export { RulesEditor };
