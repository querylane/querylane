type AppErrorSource =
  | "boot"
  | "connect"
  | "mutation"
  | "query"
  | "router"
  | "runtime"
  | "setup"
  | "setup_stream"
  | "unknown";

type AppErrorSurface = "inline" | "route" | "silent" | "toast";

interface AppUiErrorContext {
  action?: string | undefined;
  area?: string | undefined;
  componentStack?: string | null | undefined;
  endpoint?: string | undefined;
  routeId?: string | undefined;
  source?: AppErrorSource | undefined;
  stepDisplayName?: string | undefined;
  stepId?: number | string | undefined;
  surface?: AppErrorSurface | undefined;
}

export type { AppErrorSource, AppErrorSurface, AppUiErrorContext };
