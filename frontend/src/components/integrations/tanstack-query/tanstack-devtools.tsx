import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type { AnyRouter } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { useState } from "react";
import { Button } from "@/components/ui/querylane/buttons/button";

const MOUNT_STORAGE_KEY = "querylane-devtools-mounted";

const readPersistedMount = () => {
  try {
    return globalThis.window.sessionStorage.getItem(MOUNT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

const persistMount = () => {
  try {
    globalThis.window.sessionStorage.setItem(MOUNT_STORAGE_KEY, "1");

    return true;
  } catch {
    return false;
  }
};

interface TanStackDevtoolsProps {
  router: AnyRouter;
}

/**
 * Dev-only TanStack devtools, mounted on demand instead of at startup. The
 * closed query + router panels alone add ~1000 DOM nodes (~2/3 of a typical
 * page), which the browser re-runs style recalc over on every resize media
 * query flip — the main source of dev-mode resize jank. Until the launcher is
 * clicked, none of that DOM exists.
 */
export const TanStackDevtools = ({ router }: TanStackDevtoolsProps) => {
  const [isMounted, setIsMounted] = useState(readPersistedMount);

  if (!isMounted) {
    const mountDevtools = () => {
      persistMount();

      setIsMounted(true);
    };

    return (
      <Button
        className="fixed right-4 bottom-4 z-50"
        onClick={mountDevtools}
        presentation="devtools"
        size="sm"
        variant="outline"
      >
        TanStack devtools
      </Button>
    );
  }

  return (
    <>
      <ReactQueryDevtools buttonPosition="bottom-right" initialIsOpen={false} />
      <TanStackRouterDevtools
        initialIsOpen={false}
        position="bottom-right"
        router={router}
      />
    </>
  );
};
