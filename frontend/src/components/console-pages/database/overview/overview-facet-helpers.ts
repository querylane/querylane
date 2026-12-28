const EMPTY_OWNER_FILTER_VALUE = "__querylane_empty_owner__";

const EMPTY_SCHEMA_FILTER_VALUE = "__querylane_empty_schema__";

const schemaFilterValue = (row: { schemaId: string }) =>
  row.schemaId.trim() || EMPTY_SCHEMA_FILTER_VALUE;

const schemaFilterLabel = (value: string) =>
  value === EMPTY_SCHEMA_FILTER_VALUE ? "No schema" : value;

const ownerFilterValue = (row: { owner: string }) =>
  row.owner.trim() || EMPTY_OWNER_FILTER_VALUE;

const ownerFilterLabel = (value: string) =>
  value === EMPTY_OWNER_FILTER_VALUE ? "No owner" : value;

const uniqueSortedOptions = (
  values: string[],
  getLabel: (value: string) => string = (value) => value
) =>
  [...new Set(values)]
    .toSorted((left, right) => getLabel(left).localeCompare(getLabel(right)))
    .map((value) => ({ label: getLabel(value), value }));

const matchesSelectedFacet = (
  selectedValues: Set<string>,
  selectedValueCount: number,
  value: string
) => selectedValueCount === 0 || selectedValues.has(value);

export {
  matchesSelectedFacet,
  ownerFilterLabel,
  ownerFilterValue,
  schemaFilterLabel,
  schemaFilterValue,
  uniqueSortedOptions,
};
