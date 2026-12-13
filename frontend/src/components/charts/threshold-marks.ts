import { decorative } from "@tanstack/charts/mark/decorative";
import { ruleY } from "@tanstack/charts/rule";
import { text } from "@tanstack/charts/text";
import type { ChartThreshold } from "@/components/charts/chart-context";

function thresholdColor(tone: ChartThreshold["tone"]) {
  return tone === "critical"
    ? "var(--color-destructive)"
    : "var(--color-muted-foreground)";
}

export function buildThresholdMarks(
  thresholds: ChartThreshold[] | undefined,
  endTime: Date,
  dashPattern: string
) {
  const thresholdRules = (thresholds ?? []).map((threshold) =>
    decorative(
      ruleY([threshold.value], {
        id: `threshold-${threshold.value}`,
        stroke: thresholdColor(threshold.tone),
        strokeDasharray: dashPattern,
      })
    )
  );

  const thresholdLabels = (thresholds ?? []).flatMap((threshold) =>
    threshold.label === undefined
      ? []
      : [
          decorative(
            text(
              [
                {
                  label: threshold.label,
                  time: endTime,
                  value: threshold.value,
                },
              ],
              {
                anchor: "end",
                dx: -4,
                dy: -6,
                fill: "var(--color-muted-foreground)",
                fontSize: 10,
                id: `threshold-label-${threshold.value}`,
                text: "label",
                x: "time",
                y: "value",
              }
            )
          ),
        ]
  );

  return [...thresholdRules, ...thresholdLabels];
}
