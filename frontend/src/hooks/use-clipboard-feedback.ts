import { useEffect, useState } from "react";

type CopyState = "copied" | "error" | "idle";

export const useClipboardFeedback = (value: string, duration: number) => {
  const [state, setState] = useState<CopyState>("idle");

  const resetFeedback = function resetFeedback() {
    const timer =
      state === "idle"
        ? undefined
        : globalThis.setTimeout(() => {
            setState("idle");
          }, duration);

    return () => {
      globalThis.clearTimeout(timer);
    };
  };

  useEffect(resetFeedback, [duration, state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);

      setState("copied");
    } catch {
      setState("error");
    }
  };

  return { copy, state };
};
