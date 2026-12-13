import { X } from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/querylane-ui/buttons/button";
import { Badge } from "@/components/querylane-ui/content/badge";
import type { TableFilterRule } from "@/features/data-explorer/table-data/filters/filter-state";
import type { TableFilterLogic } from "@/features/data-explorer/table-data/filters/logic";
import { buildFilterLabel } from "@/features/data-explorer/table-data/filters/validation";

interface FilterChipsProps {
  logic: TableFilterLogic;
  onChange: (next: TableFilterRule[]) => void;
  rules: TableFilterRule[];
}

function FilterChips({ logic, onChange, rules }: FilterChipsProps) {
  if (rules.length === 0) {
    return null;
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {rules.map((rule, index) => (
        <Fragment key={rule.id}>
          {index > 0 ? (
            <Badge presentation="identifier" variant="outline">
              {(rule.logic ?? logic).toUpperCase()}
            </Badge>
          ) : null}
          <Badge presentation="filter" variant="secondary">
            <span className="truncate">{buildFilterLabel(rule)}</span>
            <Button
              aria-label={`Remove filter ${buildFilterLabel(rule)}`}
              className="size-4"
              onClick={() => {
                onChange(rules.filter((candidate) => candidate.id !== rule.id));
              }}
              presentation="clear"
              size="sm"
              type="button"
              variant="ghost"
            >
              <X className="size-3" />
            </Button>
          </Badge>
        </Fragment>
      ))}
      <Button
        className="h-5"
        onClick={() => {
          onChange([]);
        }}
        presentation="micro"
        size="sm"
        type="button"
        variant="ghost"
      >
        Clear
      </Button>
    </div>
  );
}

export { FilterChips };
