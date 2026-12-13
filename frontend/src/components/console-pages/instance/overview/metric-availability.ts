import type { MetricPartialErrors } from "@/lib/instance/health";

function getMetricNotice(
  partialErrors: MetricPartialErrors,
  metric: keyof MetricPartialErrors
) {
  const partialError = partialErrors[metric];

  if (!partialError) {
    return null;
  }

  return partialError.message || "Metric unavailable";
}

export { getMetricNotice };
