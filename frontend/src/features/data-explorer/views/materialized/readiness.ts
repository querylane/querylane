import { isConcurrentRefreshReady } from "@/features/data-explorer/views/materialized/model";
import type { TableIndex } from "@/protogen/querylane/console/v1alpha1/table_pb";

type ConcurrentRefreshReadiness =
  | "checking"
  | "ready"
  | "standard"
  | "unavailable";

const refreshReadinessLabel = (readiness: ConcurrentRefreshReadiness) => {
  switch (readiness) {
    case "checking": {
      return "Checking…";
    }
    case "ready": {
      return "Concurrent ready";
    }
    case "standard": {
      return "Standard only";
    }
    case "unavailable": {
      return "Unavailable";
    }
    default: {
      return readiness satisfies never;
    }
  }
};

const getConcurrentRefreshReadiness = ({
  indexes,
  indexesError,
  indexesLoaded,
  isPopulated,
}: {
  indexes: readonly TableIndex[];
  indexesError: boolean;
  indexesLoaded: boolean;
  isPopulated: boolean;
}) => {
  if (indexesError) {
    return "unavailable" as const;
  }

  if (!indexesLoaded) {
    return "checking" as const;
  }

  const readiness: ConcurrentRefreshReadiness = isConcurrentRefreshReady(
    isPopulated,
    indexes
  )
    ? "ready"
    : "standard";

  return readiness;
};

export type { ConcurrentRefreshReadiness };

export { getConcurrentRefreshReadiness, refreshReadinessLabel };
