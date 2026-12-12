import { useEffect } from "react";
import { initializeUiObservation } from "@/features/agent-drafts/ui-observation";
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
      loadTools().catch(() => {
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
