"use client";

import type { Section } from "@/components/console-pages/role/detail/role-detail-model";

const facetStateOf = (
  enabled: boolean,
  query: { error: unknown; isPending: boolean },
  options?: { deferred?: boolean }
) => {
  if (!enabled) {
    return "ready";
  }

  if (options?.deferred === true) {
    return "idle";
  }

  const hasError = Boolean(query.error);

  if (hasError) {
    return "error";
  }

  if (query.isPending) {
    return "loading";
  }

  return "ready";
};

const shouldLoadRoleFacets = (section: Section) =>
  section === "grants" || section === "access-map";

export { facetStateOf, shouldLoadRoleFacets };
