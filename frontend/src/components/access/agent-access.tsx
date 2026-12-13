import { useEffect } from "react";
import { Button } from "@/components/ui/buttons/button";
import { Dialog, DialogContent } from "@/components/ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlays/dialog/layout";
import { useAgentAccessStore } from "@/features/user-settings/agent-access";

function registerAgentSession() {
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
}

function AgentAccessIntegration() {
  const enabled = useAgentAccessStore((state) => state.enabled);
  const approval = useAgentAccessStore((state) => state.approval);

  useEffect(
    function registerAgentToolsWhileEnabled() {
      if (!enabled) {
        return undefined;
      }

      return registerAgentSession();
    },
    [enabled]
  );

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
        motion="none"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Approve one agent action?</DialogTitle>
          <DialogDescription>
            An agent action requests {approval?.action.action} on{" "}
            {approval?.action.label ?? "an unnamed control"}. Only this action
            is approved. SQL execution, database writes, and destructive actions
            must be performed manually.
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
