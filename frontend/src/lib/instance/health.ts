import { anyUnpack } from "@bufbuild/protobuf/wkt";
import { isOneOf } from "@/lib/value-guards";
import { ErrorInfoSchema } from "@/protogen/google/rpc/error_details_pb";
import type { Status } from "@/protogen/google/rpc/status_pb";

const METRIC_KEYS = [
  "connections",
  "storage",
  "cache",
  "io",
  "server_info",
] as const;

type MetricKey = (typeof METRIC_KEYS)[number];

type MetricPartialErrors = Partial<Record<MetricKey, Status>>;

const isMetricKey = (value: string | undefined): value is MetricKey =>
  isOneOf(METRIC_KEYS, value);

const getMetricKeyFromDetail = (detail: Status["details"][number]) => {
  try {
    const errorInfo = anyUnpack(detail, ErrorInfoSchema);
    const { metric } = errorInfo?.metadata ?? {};

    return isMetricKey(metric) ? metric : null;
  } catch {
    return null;
  }
};

const getMetricFromMessage = (message: string) => {
  const normalizedMessage = message.toLowerCase().replaceAll(/[^a-z0-9]/gu, "");

  return METRIC_KEYS.find((key) => normalizedMessage.includes(key));
};

const getMetricPartialErrors = (partialErrors: Status[]) => {
  const errors: MetricPartialErrors = {};

  for (const partialError of partialErrors) {
    const messageMetric = getMetricFromMessage(partialError.message);

    if (messageMetric) {
      errors[messageMetric] = partialError;
    }

    for (const detail of partialError.details) {
      const metric = getMetricKeyFromDetail(detail);

      if (metric) {
        errors[metric] = partialError;
      }
    }
  }

  return errors;
};

export type { MetricPartialErrors };

export { getMetricPartialErrors };
