import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/querylane-ui/buttons/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/querylane-ui/layout/tabs";
import {
  Dialog,
  DialogContent,
} from "@/components/querylane-ui/overlays/dialog/dialog";
import { DialogTitle } from "@/components/querylane-ui/overlays/dialog/layout";
import {
  type ExplainPlan,
  flattenPlan,
  type PlanNode,
} from "./explain-plan-model";
import { PlanMetricControls } from "./metric-controls";
import {
  defaultPlanMetric,
  largestMetricNode,
  type PlanMetric,
  planMetricValue,
} from "./metrics";
import { PlanBody } from "./plan-body";
import { PlanOverview } from "./plan-overview";
import { PlanSearch } from "./plan-search";

const LARGE_PLAN_SIZE = 40;

function PlanExplorer({
  analyze,
  plan,
  rawPlan,
}: {
  analyze: boolean;
  plan: ExplainPlan;
  rawPlan: string;
}) {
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

  useEffect(
    function revealSelectedNode() {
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
    },
    [selection, mode]
  );

  const selected = nodes.find((node) => node.id === selection.id) ?? plan.root;

  const maximum = Math.max(
    0,
    ...nodes.map((node) => planMetricValue(node, metric) ?? 0)
  );

  function selectNode(node: PlanNode) {
    setSelection({ id: node.id, inspect: true });

    setCollapsed(
      new Set([...collapsed].filter((id) => !node.id.startsWith(`${id}.`)))
    );
  }

  function toggleNode(node: PlanNode) {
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
  }

  const content = (
    <Tabs
      aria-label="Query plan"
      className="@container flex min-h-0 flex-1 flex-col"
      data-agent-hidden={true}
      onValueChange={(value: string | null) => {
        if (value === null) {
          return;
        }

        setMode(value);

        setSelection({ id: selection.id, inspect: false });

        layoutRef.current?.scrollTo({ top: 0, left: 0 });
      }}
      presentation="flush"
      role="region"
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
            onClick={() => {
              setFocused(true);
            }}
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
          onViewJson={() => {
            setMode("raw");
          }}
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

  return (
    <Dialog onOpenChange={setFocused} open={focused}>
      {!focused && content}
      <DialogContent
        data-agent-hidden={true}
        finalFocus={() => focusButtonRef.current}
        presentation="query-plan"
      >
        <DialogTitle className="sr-only">Query plan</DialogTitle>
        {focused ? content : null}
      </DialogContent>
    </Dialog>
  );
}

export { PlanExplorer };
