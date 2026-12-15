import { Check, LoaderCircle, Unplug, X } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionTestStatus } from "@/components/onboarding-wizard/hooks/use-connection-test";
import { Button } from "@/components/ui/querylane/buttons/button";

const testButtonState = {
  idle: { icon: <Unplug className="size-4" />, label: "Test connection" },
  testing: {
    icon: (
      <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
    ),
    label: "Testing…",
  },
  success: {
    icon: <Check className="size-4 text-positive-400" />,
    label: "Connected",
  },
  error: {
    icon: <X className="size-4 text-negative-400" />,
    label: "Test failed",
  },
} satisfies Record<ConnectionTestStatus, { icon: ReactElement; label: string }>;

export const ConnectionTestButton = ({
  onClick,
  status,
}: {
  onClick: () => void;
  status: ConnectionTestStatus;
}) => (
  <Button
    className="h-9"
    disabled={status === "testing"}
    onClick={onClick}
    presentation="onboarding-back"
    variant="ghost"
  >
    <span className="shrink-0">{testButtonState[status].icon}</span>
    {testButtonState[status].label}
  </Button>
);

export const ConnectionTestResult = ({
  errorMessage,
  isCurrentConfigVerified,
  status,
}: {
  errorMessage: string | null;
  isCurrentConfigVerified: boolean;
  status: ConnectionTestStatus;
}) => {
  if (status === "success" && isCurrentConfigVerified) {
    return (
      <div className="rounded-xl border border-positive-400/25 bg-positive-500/8 px-4 py-3 text-sm text-positive-100/92">
        <div className="flex items-center gap-3">
          <Check className="size-4 shrink-0 text-positive-400" />
          Connection successful. Ready to continue.
        </div>
      </div>
    );
  }

  if (
    status === "error" &&
    typeof errorMessage === "string" &&
    errorMessage.length > 0
  ) {
    return (
      <div
        className="rounded-xl border border-negative-400/20 bg-negative-500/8 px-4 py-3 text-sm text-negative-100/92"
        role="alert"
      >
        <div className="flex items-start gap-3">
          <X className="mt-0.5 size-4 shrink-0 text-negative-400" />
          <div className="space-y-1">
            <div className="font-medium">Connection failed</div>
            <div className="text-sm text-negative-200/78">{errorMessage}</div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
