import type { HealthRowModel } from "@/components/console-pages/instance/health/health-status";
import { isNonEmptyString } from "@/lib/value-guards";

const unavailableRow = ({
  id,
  label,
  reason,
}: {
  id: string;
  label: string;
  reason: string | undefined;
}) => {
  const value = isNonEmptyString(reason?.trim())
    ? reason?.trim()
    : "Not reported by the latest health check.";

  return {
    detail: [{ label: "Reason", value }],
    id,
    label,
    summary: isNonEmptyString(reason?.trim()) ? reason?.trim() : "No data",
    tone: isNonEmptyString(reason?.trim()) ? "error" : "muted",
  } satisfies HealthRowModel;
};

export { unavailableRow };
