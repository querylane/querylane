import { Crosshair } from "lucide-react";
import { Button } from "@/components/querylane-ui/buttons/button";
import { SelectItem } from "@/components/querylane-ui/forms/select/options";
import { SelectContent } from "@/components/querylane-ui/forms/select/popup";
import {
  Select,
  SelectTrigger,
  SelectValue,
} from "@/components/querylane-ui/forms/select/select";
import type { PlanNode } from "./explain-plan-model";
import { METRICS, type PlanMetric, planMetricValue } from "./metrics";

function PlanMetricControls({
  visible,
  analyze,
  hotspot,
  metric,
  nodes,
  onMetric,
  onSelect,
}: {
  visible: boolean;
  analyze: boolean;
  hotspot: PlanNode | undefined;
  metric: PlanMetric;
  nodes: PlanNode[];
  onMetric: (metric: PlanMetric) => void;
  onSelect: (node: PlanNode) => void;
}) {
  if (!visible) {
    return null;
  }

  const active = METRICS.find((item) => item.value === metric);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-4 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Select
          items={[...METRICS]}
          onValueChange={(value) => {
            if (value) {
              onMetric(value);
            }
          }}
          value={metric}
        >
          <SelectTrigger
            aria-label="Plan metric"
            className="h-7 w-36"
            presentation="compact"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {METRICS.map((item) => (
              <SelectItem
                disabled={
                  (!analyze &&
                    (item.value === "self" || item.value === "time")) ||
                  nodes.every(
                    (node) => planMetricValue(node, item.value) === undefined
                  )
                }
                key={item.value}
                value={item.value}
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">{active?.hint}</span>
      </div>
      {hotspot ? (
        <Button
          onClick={() => {
            onSelect(hotspot);
          }}
          presentation="muted"
          size="xs"
          type="button"
          variant="ghost"
        >
          <Crosshair className="size-3" />
          Find hotspot
        </Button>
      ) : null}
    </div>
  );
}

export { PlanMetricControls };
