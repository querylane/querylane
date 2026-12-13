type ContainsFilterField =
  "display_name" | "name" | "object_name" | "role_name" | "schema_name";

const MIN_SERVER_SUBSTRING_LENGTH = 2;

const SERVER_FILTER_DEBOUNCE_MS = 200;

const quoteFilterValue: (value: string) => string = (value) =>
  `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

const buildContainsFilter: (
  field: ContainsFilterField,
  value: string
) => string | undefined = (field, value) => {
  const trimmed = value.trim();

  if (trimmed.length < MIN_SERVER_SUBSTRING_LENGTH) {
    return undefined;
  }

  return `${field}:${quoteFilterValue(trimmed)}`;
};

const joinFilterConditions: (
  conditions: readonly (string | undefined)[]
) => string | undefined = (conditions) => {
  const present = conditions.filter((condition) => condition !== undefined);

  return present.length === 0 ? undefined : present.join(" AND ");
};

export {
  buildContainsFilter,
  joinFilterConditions,
  MIN_SERVER_SUBSTRING_LENGTH,
  quoteFilterValue,
  SERVER_FILTER_DEBOUNCE_MS,
};
