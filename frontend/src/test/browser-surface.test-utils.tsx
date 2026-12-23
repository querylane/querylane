import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/overlays/tooltip";

export const BrowserSurface = ({ children }: { children: ReactNode }) => (
  <TooltipProvider>
    <div className="bg-background p-6 text-foreground">{children}</div>
  </TooltipProvider>
);
