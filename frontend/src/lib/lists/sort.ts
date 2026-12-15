import type { ListSort, ListSortValue } from "./layout";

const isMissing = (value: ListSortValue) =>
  value === null ||
  value === undefined ||
  (typeof value === "number" && Number.isNaN(value));

const comparePrimitive = (
  a: Exclude<ListSortValue, null | undefined>,
  b: Exclude<ListSortValue, null | undefined>
) => {
  if (a < b) {
    return -1;
  }

  if (a > b) {
    return 1;
  }

  return 0;
};

const isTimestampParts = (
  value: unknown
): value is { seconds: bigint; nanos: number } =>
  typeof value === "object" &&
  value !== null &&
  "seconds" in value &&
  typeof value.seconds === "bigint" &&
  "nanos" in value &&
  typeof value.nanos === "number";

const isPrimitiveValue = (
  value: unknown
): value is Exclude<ListSortValue, null | undefined> =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "bigint" ||
  typeof value === "boolean";

const compareListCellValues = (a: unknown, b: unknown) => {
  if (isTimestampParts(a) && isTimestampParts(b)) {
    return (
      comparePrimitive(a.seconds, b.seconds) ||
      comparePrimitive(a.nanos, b.nanos)
    );
  }

  if (a instanceof Date && b instanceof Date) {
    return comparePrimitive(a.getTime(), b.getTime());
  }

  if (typeof a === "string" && typeof b === "string") {
    return a.localeCompare(b, "en", { numeric: true });
  }

  if (isPrimitiveValue(a) && isPrimitiveValue(b)) {
    return comparePrimitive(a, b);
  }

  return 0;
};

const compareSortValues = (
  a: ListSortValue,
  b: ListSortValue,
  descending: boolean
) => {
  const missingA = isMissing(a);
  const missingB = isMissing(b);

  if (missingA !== missingB) {
    return missingA ? 1 : -1;
  }

  if (a === undefined || a === null || b === undefined || b === null) {
    return 0;
  }

  const compared =
    typeof a === "string" && typeof b === "string"
      ? a.localeCompare(b, "en", { numeric: true })
      : comparePrimitive(a, b);

  return descending ? -compared : compared;
};

const sortListRows = <T>(
  rows: readonly T[],
  sorting: readonly ListSort[],
  accessors: Record<string, (row: T) => ListSortValue>
) => {
  const comparisons = sorting.flatMap((sort) => {
    const accessor = Object.hasOwn(accessors, sort.id)
      ? accessors[sort.id]
      : undefined;

    return accessor
      ? [(a: T, b: T) => compareSortValues(accessor(a), accessor(b), sort.desc)]
      : [];
  });

  return rows.toSorted((a, b) => {
    for (const compare of comparisons) {
      const result = compare(a, b);

      if (result !== 0) {
        return result;
      }
    }

    return 0;
  });
};

export { compareListCellValues, comparePrimitive, sortListRows };
