type FacetState = "idle" | "loading" | "error" | "ready";

interface FacetStates {
  defaults: FacetState;
  owned: FacetState;
  publicGrants: FacetState;
}

export type { FacetState, FacetStates };
