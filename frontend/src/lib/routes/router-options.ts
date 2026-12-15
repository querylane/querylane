import type { AnyRouter, NavigateOptions } from "@tanstack/react-router";

interface NetworkNavigator extends Navigator {
  connection?: {
    effectiveType?: string;
    saveData?: boolean;
  };
}

export const getDefaultPreload = () => false as const;

export const canPreloadRouteCode = () => {
  const network: NetworkNavigator | undefined =
    typeof navigator === "undefined" ? undefined : navigator;

  if (network?.onLine === false || network?.connection?.saveData === true) {
    return false;
  }

  const effectiveType = network?.connection?.effectiveType;

  return (
    effectiveType !== "slow-2g" &&
    effectiveType !== "2g" &&
    effectiveType !== "3g"
  );
};

export const getDefaultPreloadStaleTime = () => 0;

export const getDefaultViewTransition = () => {
  if (
    !(
      "window" in globalThis &&
      globalThis.window.CSS?.supports(
        "selector(:active-view-transition-type(page-navigation))"
      )
    )
  ) {
    return false;
  }

  return {
    types: ({ fromLocation, pathChanged }) =>
      fromLocation &&
      pathChanged &&
      !globalThis.window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? ["page-navigation"]
        : false,
  } satisfies NonNullable<NavigateOptions<AnyRouter>["viewTransition"]>;
};
