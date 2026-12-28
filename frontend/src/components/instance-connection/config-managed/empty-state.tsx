import { FileText } from "lucide-react";
import {
  buildConfigManagedInstanceSnippet,
  DEFAULT_CONFIG_FILE_PATH,
} from "@/components/instance-connection/config-managed/guidance";
import { EmptyState } from "@/components/section-feedback/empty-state";
import { Button } from "@/components/ui/buttons/button";
import { useClipboardFeedback } from "@/hooks/use-clipboard-feedback";

const COPY_FEEDBACK_RESET_MS = 2000;

interface ConfigManagedEmptyStateProps {
  configFilePath?: string | undefined;
  variant?: "inline" | "fullscreen";
}

export const ConfigManagedEmptyState = ({
  configFilePath = DEFAULT_CONFIG_FILE_PATH,
  variant = "inline",
}: ConfigManagedEmptyStateProps) => {
  const snippet = buildConfigManagedInstanceSnippet(configFilePath);

  const { copy, state: copyState } = useClipboardFeedback(
    snippet,
    COPY_FEEDBACK_RESET_MS
  );

  const emptyState = (
    <EmptyState
      action={
        <div className="flex flex-col items-center gap-3">
          <code className="rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground">
            {configFilePath}
          </code>
          <Button onClick={copy} size="sm" type="button" variant="outline">
            Copy YAML snippet
          </Button>
          {copyState === "copied" ? (
            <span className="text-xs text-muted-foreground">
              Copied YAML snippet.
            </span>
          ) : null}
          {copyState === "error" ? (
            <span className="text-xs text-destructive" role="alert">
              Could not copy YAML snippet.
            </span>
          ) : null}
        </div>
      }
      description="Instances are managed via the server configuration file. Add an instance block, then restart the server to see it here."
      icon={FileText}
      title="No instances configured"
    />
  );

  if (variant === "fullscreen") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="w-full max-w-lg">{emptyState}</div>
      </div>
    );
  }

  return emptyState;
};
