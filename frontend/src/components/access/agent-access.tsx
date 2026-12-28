import { useEffect } from "react";
import { Button } from "@/components/ui/buttons/button";
import { Dialog, DialogContent } from "@/components/ui/overlays/dialog/dialog";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlays/dialog/layout";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";
import { useAgentAccessStore } from "@/features/user-settings/agent-access";
import { observeTask } from "@/lib/background-task";

const registerAgentSession = () => {
  let active = true;
  let unregister: (() => void) | undefined;

  const register = async () => {
    const { registerAgentTools } = await import(
      "@/features/user-settings/agent-tools"
    );

    if (active) {
      unregister = registerAgentTools();
    }
  };

  observeTask(register(), () => {
    if (active) {
      useAgentAccessStore.getState().setEnabled(false);
    }
  });

  return () => {
    active = false;

    unregister?.();

    useAgentAccessStore.getState().approval?.decide(false);
  };
};

const AgentAccessIntegration = () => {
  const enabled = useAgentAccessStore((state) => state.enabled);
  const approval = useAgentAccessStore((state) => state.approval);
  const reviewPending = useAgentDraftStore((state) => state.reviewPending);

  const registerAgentToolsWhileEnabled =
    function registerAgentToolsWhileEnabled() {
      return enabled ? registerAgentSession() : undefined;
    };

  useEffect(registerAgentToolsWhileEnabled, [enabled]);

  const changeVisibility = (open: boolean) => {
    if (!open) {
      approval?.decide(false);
    }
  };

  const deny = () => approval?.decide(false);

  const approve = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (event.isTrusted) {
      approval?.decide(true);
    }
  };

  return (
    <Dialog onOpenChange={changeVisibility} open={approval !== null}>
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
        {reviewPending ? (
          <output className="text-sm text-muted-foreground">
            Waiting for draft history before approval…
          </output>
        ) : null}
        <DialogFooter>
          <Button onClick={deny} type="button" variant="outline">
            Deny action
          </Button>
          <Button disabled={reviewPending} onClick={approve} type="button">
            Approve action
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export { AgentAccessIntegration };
