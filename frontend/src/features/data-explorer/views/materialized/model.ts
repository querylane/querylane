import type { TableIndex } from "@/protogen/querylane/console/v1alpha1/table_pb";

const isConcurrentRefreshReady = (
  isPopulated: boolean,
  indexes: readonly TableIndex[]
) =>
  isPopulated &&
  indexes.some(
    (index) =>
      index.isUnique &&
      index.isValid &&
      !index.hasExpression &&
      index.predicate.trim() === ""
  );

export { isConcurrentRefreshReady };
