import type { ChartDefinition } from "@tanstack/charts/react";
import { Chart } from "@tanstack/charts/react";
import type { ChartValue } from "@tanstack/charts/types/core";

interface ResponsiveChartProps<
  Datum,
  HorizontalValue extends ChartValue,
  VerticalValue extends ChartValue,
> {
  ariaLabel: string;
  definition: ChartDefinition<Datum, HorizontalValue, VerticalValue>;
  initialWidth: number;
}

/**
 * Lets TanStack observe both dimensions of Querylane's CSS-sized chart slots.
 * The parent must constrain the height independently of the chart surface.
 */
const ResponsiveChart = <
  Datum,
  HorizontalValue extends ChartValue,
  VerticalValue extends ChartValue,
>({
  ariaLabel,
  definition,
  initialWidth,
}: ResponsiveChartProps<Datum, HorizontalValue, VerticalValue>) => (
  <Chart
    ariaLabel={ariaLabel}
    className="h-full! min-h-0 w-full min-w-0"
    definition={definition}
    initialWidth={initialWidth}
  />
);

export { ResponsiveChart };
