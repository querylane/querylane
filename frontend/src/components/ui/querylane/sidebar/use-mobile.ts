import { useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 1024;
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

const subscribe = (onChange: () => void) => {
  const media = globalThis.window.matchMedia(MOBILE_QUERY);

  media.addEventListener("change", onChange);

  return () => {
    media.removeEventListener("change", onChange);
  };
};

const getSnapshot = () => globalThis.window.matchMedia(MOBILE_QUERY).matches;

const getServerSnapshot = () => false;

const useIsMobile = () =>
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

export { useIsMobile };
