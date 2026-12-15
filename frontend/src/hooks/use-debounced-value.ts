import { useEffect, useState } from "react";

const useDebouncedValue = <T>(value: T, delayMs: number) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  const updateDebouncedValue = function updateDebouncedValue() {
    const timeoutId = globalThis.window.setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      globalThis.window.clearTimeout(timeoutId);
    };
  };

  useEffect(updateDebouncedValue, [delayMs, value]);

  return debouncedValue;
};

export { useDebouncedValue };
