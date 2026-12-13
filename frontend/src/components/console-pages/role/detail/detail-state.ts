"use client";

import type { Section } from "@/components/console-pages/role/detail/role-detail-model";

function facetStateOf(
  enabled: boolean,
  query: { error: unknown; isPending: boolean },
  options?: { deferred?: boolean }
) {
  if (!enabled) {
    return "ready";
  }

  if (options?.deferred === true) {
    return "idle";
  }

  if (Boolean(query.error)) {
    return "error";
  }

  if (query.isPending) {
    return "loading";
  }

  return "ready";
}

function shouldLoadRoleFacets(section: Section) {
  return section === "grants" || section === "access-map";
}

export { facetStateOf, shouldLoadRoleFacets };
