import type { ErrorComponentProps } from "@tanstack/react-router";
import { DatabaseLayout } from "@/components/shell/database-layout";
import { RouteErrorView } from "@/components/shell/route/error-view";

export const InstanceLayoutErrorComponent = ({
  error,
  reset,
}: ErrorComponentProps) => (
  <DatabaseLayout>
    <RouteErrorView error={error} fillViewport={true} reset={reset} />
  </DatabaseLayout>
);
