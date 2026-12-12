import type { AgentAction } from "@ui-sdk/react/agent";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAgentAccessStore } from "@/features/user-settings/agent-access";

function describeToggle(component: string, target: string, checked: boolean) {
  if (component === "checkbox" || component === "base-checkbox") {
    return `${checked ? "Check" : "Uncheck"} ${target}`;
  }
  return `Turn ${target} ${checked ? "on" : "off"}`;
}

function describeAction({ action, args, component, label }: AgentAction) {
  const target = label ?? "an unnamed control";
  // Only describe boolean directions. Other arguments can contain credentials.
  const [value] = args;
  if (action === "setChecked" && typeof value === "boolean") {
    return describeToggle(component, target, value);
  }
  if (action === "setOpen" && typeof value === "boolean") {
    return `${value ? "Open" : "Close"} ${target}`;
  }
  switch (action) {
    case "press":
      return `Press ${target}`;
    case "focus":
      return `Focus ${target}`;
    case "setValue":
      return `Change ${target}`;
    case "clear":
      return `Clear ${target}`;
    case "setDisplayName":
      return "Change the draft instance name";
    case "setLabels":
      return "Change the draft instance labels";
    case "setSslMode":
      return "Change the draft SSL mode";
    case "setSslNegotiation":
      return "Change the draft SSL negotiation";
    default:
      return `Request: ${action} on ${target}`;
  }
}

function AgentAccessIntegration() {
  const enabled = useAgentAccessStore((state) => state.enabled);
  const approval = useAgentAccessStore((state) => state.approval);
  useEffect(
    function registerAgentToolsWhileEnabled() {
      if (!enabled) {
        return undefined;
      }
      let active = true;
      let unregister: (() => void) | undefined;
      import("@/features/user-settings/agent-tools")
        .then(({ registerAgentTools }) => {
          if (!active) {
            return undefined;
          }
          unregister = registerAgentTools();
          return undefined;
        })
        .catch(() => {
          if (active) {
            useAgentAccessStore.getState().setEnabled(false);
          }
        });
      return () => {
        active = false;
        unregister?.();
        useAgentAccessStore.getState().approval?.decide(false);
      };
    },
    [enabled]
  );

  if (!enabled) {
    return null;
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          approval?.decide(false);
        }
      }}
      open={approval !== null}
    >
      <DialogContent
        data-agent-hidden={true}
        data-querylane-agent-approval={true}
        motion="none"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Approve one agent action?</DialogTitle>
          <DialogDescription>
            <strong className="mb-2 block font-medium text-foreground">
              {approval ? describeAction(approval.action) : null}
            </strong>
            Approval covers this action only. You still run SQL and save or
            delete data yourself.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            onClick={() => approval?.decide(false)}
            type="button"
            variant="outline"
          >
            Deny action
          </Button>
          <Button
            onClick={(event) => {
              if (event.isTrusted) {
                approval?.decide(true);
              }
            }}
            type="button"
          >
            Approve action
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { AgentAccessIntegration };
