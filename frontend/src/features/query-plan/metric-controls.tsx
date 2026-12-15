import { Crosshair } from "lucide-react";
import { Button } from "@/components/ui/querylane/buttons/button";
import { SelectItem } from "@/components/ui/querylane/forms/select/options";
import { SelectContent } from "@/components/ui/querylane/forms/select/popup";
import {
  Select,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/querylane/forms/select/select";
import type { PlanNode } from "./explain-plan-model";
import type { PlanMetric } from "./metrics";
import { METRICS, planMetricValue } from "./metrics";

const PlanMetricControls = ({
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
}) => {
  if (!visible) {
    return null;
  }

  const active = METRICS.find((item) => item.value === metric);

  const changeMetric = (value: PlanMetric | null) => {
    if (value) {
      onMetric(value);
    }
  };

  const findHotspot = () => {
    if (hotspot) {
      onSelect(hotspot);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-4 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Select
          items={[...METRICS]}
          onValueChange={changeMetric}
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
          onClick={findHotspot}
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
};

export { PlanMetricControls };
