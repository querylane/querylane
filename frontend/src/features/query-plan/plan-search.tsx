import { useState } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";
import { Input } from "@/components/ui/querylane/forms/input";
import { PlanFindings } from "@/features/query-plan/plan-findings";
import type { PlanNode } from "./explain-plan-model";
import { planNodeTitle } from "./explain-plan-model";

const PlanSearch = ({
  nodes,
  onSelect,
}: {
  nodes: PlanNode[];
  onSelect: (node: PlanNode) => void;
}) => {
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();

  const matches = term
    ? nodes.filter((node) =>
        planNodeTitle(node).toLocaleLowerCase().includes(term)
      )
    : [];

  const changeQuery = (value: string) => {
    setQuery(value);
  };

  return (
    <div className="border-b px-4 py-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Search plan operators"
          className="h-7"
          onValueChange={changeQuery}
          placeholder="Search operators, relations or indexes"
          presentation="compact"
          type="search"
          value={query}
        />
        <PlanFindings nodes={nodes} onSelect={onSelect} />
      </div>
      {term && matches.length > 0 ? (
        <ul
          aria-label="Matching operators"
          className="mt-2 max-h-40 overflow-auto"
        >
          {matches.map((node) => {
            const selectMatch = () => {
              onSelect(node);
            };

            return (
              <li key={node.id}>
                <Button
                  aria-label={`Inspect ${planNodeTitle(node)}`}
                  className="h-auto max-w-full"
                  onClick={selectMatch}
                  presentation="sql-plan-node"
                  type="button"
                  variant="ghost"
                >
                  <span className="truncate">{planNodeTitle(node)}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {term && matches.length === 0 ? (
        <output className="mt-2 block text-xs text-muted-foreground">
          No matching operators.
        </output>
      ) : null}
    </div>
  );
};

export { PlanSearch };
