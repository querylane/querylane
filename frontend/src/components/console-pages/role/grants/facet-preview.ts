"use client";

import type { FacetState } from "@/components/console-pages/role/grants/model/facets";

const EM_DASH = "—";

type LoadedFacetState = Exclude<FacetState, "idle">;

function loadedFacetState(state: FacetState) {
  return state === "idle" ? "loading" : state;
}

export type { LoadedFacetState };

export { EM_DASH, loadedFacetState };
