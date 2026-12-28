import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/querylane/layout/tabs";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/querylane/overlays/dialog/dialog";
import { DialogTitle } from "@/components/ui/querylane/overlays/dialog/layout";
import type { ExplainPlan, PlanNode } from "./explain-plan-model";
import { flattenPlan } from "./explain-plan-model";
import { PlanMetricControls } from "./metric-controls";
import type { PlanMetric } from "./metrics";
import {
  defaultPlanMetric,
  largestMetricNode,
  planMetricValue,
} from "./metrics";
import { PlanBody } from "./plan-body";
import { PlanOverview } from "./plan-overview";
import { PlanSearch } from "./plan-search";

const LARGE_PLAN_SIZE = 40;

const PlanExplorer = ({
  analyze,
  plan,
  rawPlan,
}: {
  analyze: boolean;
  plan: ExplainPlan;
  rawPlan: string;
}) => {
  const nodes = flattenPlan(plan.root);
  const initialMetric = defaultPlanMetric(nodes, analyze);

  const initialHotspot =
    initialMetric === "self"
      ? largestMetricNode(nodes, initialMetric)
      : undefined;

  const [metric, setMetric] = useState<PlanMetric>(initialMetric);
  const hotspot = largestMetricNode(nodes, metric);

  const [selection, setSelection] = useState({
    id: initialHotspot?.id ?? plan.root.id,
    inspect: false,
  });

  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

  const [mode, setMode] = useState(
    nodes.length > LARGE_PLAN_SIZE ? "tree" : "map"
  );

  const [focused, setFocused] = useState(false);
  const focusButtonRef = useRef<HTMLButtonElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);

  const revealSelectedNode = function revealSelectedNode() {
    const layout = layoutRef.current;

    const stacked =
      layout && getComputedStyle(layout).flexDirection === "column";

    if (selection.inspect && stacked === true) {
      layout.querySelector("aside")?.scrollIntoView({ block: "nearest" });
    } else if (mode === "tree") {
      tableRef.current
        ?.querySelector(`[data-plan-node="${selection.id}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  useEffect(revealSelectedNode, [selection, mode]);

  const selected = nodes.find((node) => node.id === selection.id) ?? plan.root;

  const maximum = Math.max(
    0,
    ...nodes.map((node) => planMetricValue(node, metric) ?? 0)
  );

  const selectNode = (node: PlanNode) => {
    setSelection({ id: node.id, inspect: true });

    setCollapsed(
      new Set([...collapsed].filter((id) => !node.id.startsWith(`${id}.`)))
    );
  };

  const toggleNode = (node: PlanNode) => {
    const next = new Set(collapsed);

    if (next.has(node.id)) {
      next.delete(node.id);
    } else {
      next.add(node.id);

      if (selection.id?.startsWith(`${node.id}.`)) {
        setSelection({ id: node.id, inspect: false });
      }
    }

    setCollapsed(next);
  };

  const changeMode = (value: string | null) => {
    if (value === null) {
      return;
    }

    setMode(value);

    setSelection({ id: selection.id, inspect: false });

    layoutRef.current?.scrollTo({ top: 0, left: 0 });
  };

  const focusPlan = () => {
    setFocused(true);
  };

  const showJson = () => {
    setMode("raw");
  };

  const content = (
    <Tabs
      className="@container flex min-h-0 flex-1 flex-col"
      data-agent-hidden={true}
      onValueChange={changeMode}
      presentation="flush"
      render={<section aria-label="Query plan" />}
      value={mode}
    >
      {!focused && <h2 className="sr-only">Query plan</h2>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2">
        <TabsList aria-label="Plan display" className="h-7">
          <TabsTrigger className="h-6" presentation="sql-plan-mode" value="map">
            Map
          </TabsTrigger>
          <TabsTrigger
            className="h-6"
            presentation="sql-plan-mode"
            value="tree"
          >
            Operators
          </TabsTrigger>
          <TabsTrigger
            className="h-6"
            presentation="sql-plan-mode"
            value="timing"
          >
            Timing
          </TabsTrigger>
          <TabsTrigger className="h-6" presentation="sql-plan-mode" value="raw">
            JSON
          </TabsTrigger>
        </TabsList>
        {focused ? (
          <span className="mr-8 text-xs text-muted-foreground">
            Plan analysis
          </span>
        ) : (
          <Button
            onClick={focusPlan}
            presentation="compact"
            ref={focusButtonRef}
            size="xs"
            type="button"
            variant="ghost"
          >
            <span aria-hidden="true">↗</span>
            Focus plan
          </Button>
        )}
      </div>
      {mode === "raw" ? null : (
        <>
          <PlanOverview
            nodes={nodes}
            onSelect={selectNode}
            plan={plan}
            selectedId={selected?.id ?? plan.root.id}
          />
          <PlanMetricControls
            analyze={analyze}
            hotspot={hotspot}
            metric={metric}
            nodes={nodes}
            onMetric={setMetric}
            onSelect={selectNode}
            visible={mode !== "timing"}
          />
          <PlanSearch nodes={nodes} onSelect={selectNode} />
        </>
      )}
      <TabsContent className="flex min-h-0 flex-1 flex-col" value={mode}>
        <PlanBody
          layoutRef={layoutRef}
          mode={mode}
          onViewJson={showJson}
          plan={plan}
          rawPlan={rawPlan}
          rows={{
            collapsed,
            maximum,
            metric,
            node: plan.root,
            onSelect: selectNode,
            onToggle: toggleNode,
            selectedId: selected.id,
          }}
          selected={selected}
          selection={selection}
          tableRef={tableRef}
        />
      </TabsContent>
    </Tabs>
  );

  const restoreFocus = () => focusButtonRef.current;

  return (
    <Dialog onOpenChange={setFocused} open={focused}>
      {!focused && content}
      <DialogContent
        data-agent-hidden={true}
        finalFocus={restoreFocus}
        presentation="query-plan"
      >
        <DialogTitle className="sr-only">Query plan</DialogTitle>
        {focused ? content : null}
      </DialogContent>
    </Dialog>
  );
};

export { PlanExplorer };
