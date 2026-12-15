import { useEffect, useRef, useState } from "react";

interface DelayedFlagOptions {
  delayMs?: number | undefined;
  minDurationMs?: number | undefined;
}

const remainingDuration = (startedAt: number | undefined, minimum: number) => {
  const now = Date.now();

  return (startedAt ?? now) + minimum - now;
};

const useDelayedFlag = (active: boolean, options: DelayedFlagOptions = {}) => {
  const { delayMs = 200, minDurationMs = 400 } = options;
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | undefined>(undefined);

  const syncDelayedFlagVisibility = function syncDelayedFlagVisibility() {
    let timer: ReturnType<typeof globalThis.setTimeout> | undefined;

    const commitVisibility = () => {
      shownAtRef.current = active ? Date.now() : undefined;

      setVisible(active);
    };

    if (active && !visible) {
      timer = globalThis.setTimeout(commitVisibility, delayMs);
    } else if (visible && !active) {
      const remaining = remainingDuration(shownAtRef.current, minDurationMs);

      if (remaining <= 0) {
        commitVisibility();
      } else {
        timer = globalThis.setTimeout(commitVisibility, remaining);
      }
    }

    return () => {
      globalThis.clearTimeout(timer);
    };
  };

  useEffect(syncDelayedFlagVisibility, [
    active,
    delayMs,
    minDurationMs,
    visible,
  ]);

  return visible;
};

export type { DelayedFlagOptions };

export { useDelayedFlag };
