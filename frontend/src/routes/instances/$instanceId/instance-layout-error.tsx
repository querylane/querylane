import type { ErrorComponentProps } from "@tanstack/react-router";
import { DatabaseLayout } from "@/components/shell/database-layout";
import { RouteErrorView } from "@/components/shell/route/error-view";

export function InstanceLayoutErrorComponent({
  error,
  reset,
}: ErrorComponentProps) {
  return (
    <DatabaseLayout>
      <RouteErrorView error={error} fillViewport={true} reset={reset} />
    </DatabaseLayout>
  );
}
