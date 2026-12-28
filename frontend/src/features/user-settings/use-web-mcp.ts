import { useEffect } from "react";
import { initializeUiObservation } from "@/features/agent-drafts/ui-observation";
import { observeTask } from "@/lib/background-task";
import { useAgentAccessStore } from "./agent-access";

export function useWebMcp() {
  const enabled = useAgentAccessStore((state) => state.enabled);
  useEffect(
    function registerWebMcp() {
      if (!enabled) {
        return undefined;
      }
      const stopObserving = initializeUiObservation();
      let active = true;
      let unregister: (() => void) | undefined;
      async function loadTools() {
        const { registerAgentTools } = await import("./agent-tools");
        if (active) {
          unregister = registerAgentTools();
        }
      }
      observeTask(loadTools(), () => {
        if (active) {
          useAgentAccessStore.getState().setEnabled(false);
        }
      });
      return () => {
        active = false;
        unregister?.();
        stopObserving();
      };
    },
    [enabled]
  );
}
