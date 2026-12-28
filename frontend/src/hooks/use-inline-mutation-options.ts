import { useLayoutEffect, useRef } from "react";

// MutationCache reports failures even after the form that submitted them
// unmounts. Choose the surface when the error arrives, not at submission.
export function useInlineMutationOptions() {
  const mountedRef = useRef(false);
  useLayoutEffect(function ownInlineNotice() {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  return {
    meta: {
      get appErrorSurface() {
        return mountedRef.current ? "inline" : "toast";
      },
    },
  };
}
