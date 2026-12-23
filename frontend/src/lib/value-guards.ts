const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isUnknownArray = (value: unknown): value is unknown[] =>
  Array.isArray(value);

const isOneOf = <const Values extends readonly unknown[]>(
  values: Values,
  value: unknown
): value is Values[number] => values.includes(value);

export { isNonEmptyString, isOneOf, isRecord, isUnknownArray };
