import type { RenderOptions, RenderResult } from "@rstest/browser-react";
import { act, render as renderReact } from "@rstest/browser-react";
import type { ReactNode } from "react";
import { createElement } from "react";
import { TooltipProvider } from "@/components/ui/overlays/tooltip";

const render = async (ui: ReactNode, options?: RenderOptions) => {
  let result: RenderResult | undefined;

  await act(async () => {
    result = await renderReact(createElement(TooltipProvider, {}, ui), options);
  });

  if (result === undefined) {
    throw new Error("React render did not complete");
  }

  const mounted = result;

  return {
    ...mounted,
    rerender: async (next: ReactNode) => {
      await act(async () => {
        await mounted.rerender(createElement(TooltipProvider, {}, next));
      });
    },
  };
};

export { render };
