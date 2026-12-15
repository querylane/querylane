interface CellCoordinate {
  columnIndex: number;
  rowIndex: number;
}

interface CellSelectionRange {
  anchor: CellCoordinate;
  focus: CellCoordinate;
}

interface CellSelectionBounds {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

const coordinatesEqual = (first: CellCoordinate, second: CellCoordinate) =>
  first.columnIndex === second.columnIndex &&
  first.rowIndex === second.rowIndex;

const getCellSelectionBounds = (range: CellSelectionRange) =>
  ({
    bottom: Math.max(range.anchor.rowIndex, range.focus.rowIndex),
    left: Math.min(range.anchor.columnIndex, range.focus.columnIndex),
    right: Math.max(range.anchor.columnIndex, range.focus.columnIndex),
    top: Math.min(range.anchor.rowIndex, range.focus.rowIndex),
  }) satisfies CellSelectionBounds;

const cellSelectionBoundsArea = (bounds: CellSelectionBounds) =>
  (bounds.right - bounds.left + 1) * (bounds.bottom - bounds.top + 1);

const cellSelectionRangeFromBounds = (bounds: CellSelectionBounds) =>
  ({
    anchor: {
      columnIndex: bounds.left,
      rowIndex: bounds.top,
    },
    focus: {
      columnIndex: bounds.right,
      rowIndex: bounds.bottom,
    },
  }) satisfies CellSelectionRange;

const intersectCellSelectionBounds = (
  first: CellSelectionBounds,
  second: CellSelectionBounds
) => {
  const intersection = {
    bottom: Math.min(first.bottom, second.bottom),
    left: Math.max(first.left, second.left),
    right: Math.min(first.right, second.right),
    top: Math.max(first.top, second.top),
  };

  return intersection.left <= intersection.right &&
    intersection.top <= intersection.bottom
    ? intersection
    : undefined;
};

const subtractCellSelectionRange = (
  range: CellSelectionRange,
  excludedRange: CellSelectionRange
) => {
  const bounds = getCellSelectionBounds(range);

  const intersection = intersectCellSelectionBounds(
    bounds,
    getCellSelectionBounds(excludedRange)
  );

  if (!intersection) {
    return [range] satisfies CellSelectionRange[];
  }

  const remainingBounds = [
    {
      bottom: intersection.top - 1,
      left: bounds.left,
      right: bounds.right,
      top: bounds.top,
    },
    {
      bottom: bounds.bottom,
      left: bounds.left,
      right: bounds.right,
      top: intersection.bottom + 1,
    },
    {
      bottom: intersection.bottom,
      left: bounds.left,
      right: intersection.left - 1,
      top: intersection.top,
    },
    {
      bottom: intersection.bottom,
      left: intersection.right + 1,
      right: bounds.right,
      top: intersection.top,
    },
  ];

  return remainingBounds.flatMap((remaining) =>
    remaining.left <= remaining.right && remaining.top <= remaining.bottom
      ? [cellSelectionRangeFromBounds(remaining)]
      : []
  );
};

const mergeCellSelectionRanges = (
  first: CellSelectionRange,
  second: CellSelectionRange
) => {
  const firstBounds = getCellSelectionBounds(first);
  const secondBounds = getCellSelectionBounds(second);

  const mergedBounds = {
    bottom: Math.max(firstBounds.bottom, secondBounds.bottom),
    left: Math.min(firstBounds.left, secondBounds.left),
    right: Math.max(firstBounds.right, secondBounds.right),
    top: Math.min(firstBounds.top, secondBounds.top),
  };

  const overlapWidth = Math.max(
    0,
    Math.min(firstBounds.right, secondBounds.right) -
      Math.max(firstBounds.left, secondBounds.left) +
      1
  );

  const overlapHeight = Math.max(
    0,
    Math.min(firstBounds.bottom, secondBounds.bottom) -
      Math.max(firstBounds.top, secondBounds.top) +
      1
  );

  const unionArea =
    cellSelectionBoundsArea(firstBounds) +
    cellSelectionBoundsArea(secondBounds) -
    overlapWidth * overlapHeight;

  return cellSelectionBoundsArea(mergedBounds) === unionArea
    ? cellSelectionRangeFromBounds(mergedBounds)
    : undefined;
};

const normalizeLatestCellSelectionRange = (
  ranges: readonly CellSelectionRange[]
) => {
  const latestRange = ranges.at(-1);

  if (!latestRange) {
    return [] satisfies CellSelectionRange[];
  }

  const normalized = ranges
    .slice(0, -1)
    .flatMap((range) => subtractCellSelectionRange(range, latestRange));

  let mergedRange = latestRange;
  let index = 0;

  while (index < normalized.length) {
    const candidate = normalized[index];

    if (candidate === undefined) {
      index += 1;

      continue;
    }

    const merged = mergeCellSelectionRanges(candidate, mergedRange);

    if (merged === undefined) {
      index += 1;

      continue;
    }

    mergedRange = merged;

    normalized.splice(index, 1);

    index = 0;
  }

  normalized.push(mergedRange);

  return normalized;
};

export type { CellCoordinate, CellSelectionBounds, CellSelectionRange };

export {
  coordinatesEqual,
  getCellSelectionBounds,
  normalizeLatestCellSelectionRange,
};
