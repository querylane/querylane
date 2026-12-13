const EMPTY_OWNER_FILTER_VALUE = "__querylane_empty_owner__";

const EMPTY_SCHEMA_FILTER_VALUE = "__querylane_empty_schema__";

function schemaFilterValue(row: { schemaId: string }) {
  return row.schemaId.trim() || EMPTY_SCHEMA_FILTER_VALUE;
}

function schemaFilterLabel(value: string) {
  return value === EMPTY_SCHEMA_FILTER_VALUE ? "No schema" : value;
}

function ownerFilterValue(row: { owner: string }) {
  return row.owner.trim() || EMPTY_OWNER_FILTER_VALUE;
}

function ownerFilterLabel(value: string) {
  return value === EMPTY_OWNER_FILTER_VALUE ? "No owner" : value;
}

function uniqueSortedOptions(
  values: string[],
  getLabel: (value: string) => string = (value) => value
) {
  return [...new Set(values)]
    .toSorted((left, right) => getLabel(left).localeCompare(getLabel(right)))
    .map((value) => ({ label: getLabel(value), value }));
}

function matchesSelectedFacet(
  selectedValues: Set<string>,
  selectedValueCount: number,
  value: string
) {
  return selectedValueCount === 0 || selectedValues.has(value);
}

export {
  matchesSelectedFacet,
  ownerFilterLabel,
  ownerFilterValue,
  schemaFilterLabel,
  schemaFilterValue,
  uniqueSortedOptions,
};
