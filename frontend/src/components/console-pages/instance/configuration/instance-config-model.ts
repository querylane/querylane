interface InstanceLabelEntry {
  id: string;
  key: string;
  value: string;
}

const createLabelEntry = (key = "", value = "") =>
  ({
    id: crypto.randomUUID(),
    key,
    value,
  }) satisfies InstanceLabelEntry;

const labelsToEntries = (labels: Record<string, string>) =>
  Object.entries(labels).map(([key, value]) => createLabelEntry(key, value));

const sortLabels = (labels: InstanceLabelEntry[]) =>
  labels
    .map(({ key, value }) => ({ key, value }))
    .toSorted(
      (left, right) =>
        left.key.localeCompare(right.key) ||
        left.value.localeCompare(right.value)
    );

const labelsEqual = (a: InstanceLabelEntry[], b: InstanceLabelEntry[]) => {
  if (a.length !== b.length) {
    return false;
  }

  const sortedA = sortLabels(a);
  const sortedB = sortLabels(b);

  for (const [index, label] of sortedA.entries()) {
    const other = sortedB[index];

    if (label.key !== other?.key || label.value !== other.value) {
      return false;
    }
  }

  return true;
};

const labelsToMap = (labels: InstanceLabelEntry[]) =>
  Object.fromEntries(labels.map((label) => [label.key.trim(), label.value]));

export type { InstanceLabelEntry };

export { createLabelEntry, labelsEqual, labelsToEntries, labelsToMap };
