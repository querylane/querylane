type ResourceCollectionQueryStatus = "error" | "idle" | "pending" | "success";

type ResourceCollectionSuppressedReason =
  | "instance-not-connected"
  | "permission-denied";

interface ResourceCollectionQueryState {
  error: unknown;
  hasData: boolean;
  hasResolved: boolean;
  isFetching: boolean;
  isPending: boolean;
  isSuppressed: boolean;
  status: ResourceCollectionQueryStatus;
  suppressedReason: ResourceCollectionSuppressedReason | null;
}

export type {
  ResourceCollectionQueryState,
  ResourceCollectionQueryStatus,
  ResourceCollectionSuppressedReason,
};
