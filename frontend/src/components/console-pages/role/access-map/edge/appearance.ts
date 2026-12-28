"use client";

import type { RolesAccessMapEdge } from "@/components/console-pages/role/access-map/edge-records";
import { assertNever } from "@/lib/assert-never";

const edgeToneClass = (tone: RolesAccessMapEdge["tone"]) => {
  switch (tone) {
    case "default": {
      return "stroke-positive-500/80 [stroke-dasharray:2_4]";
    }
    case "direct": {
      return "stroke-info-500/80";
    }
    case "member": {
      return "stroke-muted-foreground/60";
    }
    case "owner": {
      return "stroke-warning-500/80";
    }
    case "public": {
      return "stroke-negative-500/75 [stroke-dasharray:6_4]";
    }
    default: {
      return assertNever(tone);
    }
  }
};

export { edgeToneClass };
