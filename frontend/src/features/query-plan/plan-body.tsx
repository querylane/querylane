import type { ComponentProps, RefObject } from "react";
import type { ExplainPlan, PlanNode } from "./explain-plan-model";
import { flattenPlan } from "./explain-plan-model";
import { OperatorTree } from "./operator-tree";
import { PlanMap } from "./plan-map";
import { PlanNodeInspector } from "./plan-node-inspector";
import { PlanTiming } from "./plan-timing";
import { RawPlan } from "./raw-plan";

const PlanBody = ({
  plan,
  mode,
  rawPlan,
  selected,
  selection,
  rows,
  onViewJson,
  layoutRef,
  tableRef,
}: {
  plan: ExplainPlan;
  mode: string;
  rawPlan: string;
  selected: PlanNode;
  selection: { id: string; inspect: boolean };
  rows: ComponentProps<typeof OperatorTree>["rows"];
  onViewJson: () => void;
  layoutRef: RefObject<HTMLDivElement | null>;
  tableRef: RefObject<HTMLDivElement | null>;
}) => {
  if (mode === "raw") {
    return (
      <div className="min-h-0 flex-1 overflow-auto">
        <RawPlan rawPlan={rawPlan} />
      </div>
    );
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-auto @4xl:flex-row @4xl:overflow-hidden"
      ref={layoutRef}
    >
      <PlanVisualization
        mode={mode}
        plan={plan}
        rows={rows}
        selection={selection}
        tableRef={tableRef}
      />
      <PlanNodeInspector
        node={selected}
        onViewJson={onViewJson}
        parallel={Boolean(plan.root.parallel)}
      />
    </div>
  );
};

const PlanVisualization = ({
  mode,
  plan,
  rows,
  selection,
  tableRef,
}: {
  mode: string;
  plan: ExplainPlan;
  rows: ComponentProps<typeof OperatorTree>["rows"];
  selection: { id: string; inspect: boolean };
  tableRef: RefObject<HTMLDivElement | null>;
}) => {
  const { onSelect: handleSelect } = rows;

  if (mode === "timing") {
    return (
      <PlanTiming
        nodes={flattenPlan(plan.root)}
        onSelect={handleSelect}
        selectedId={rows.selectedId}
      />
    );
  }

  if (mode === "map") {
    return (
      <PlanMap
        metric={rows.metric}
        onSelect={handleSelect}
        root={plan.root}
        selection={selection}
      />
    );
  }

  return <OperatorTree rows={rows} tableRef={tableRef} />;
};

export { PlanBody };
