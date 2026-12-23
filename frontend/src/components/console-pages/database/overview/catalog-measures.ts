const formatCatalogCount = (count: number, partial: boolean) =>
  `${count.toLocaleString()}${partial ? "+" : ""}`;

const formatCatalogMeasure = (value: string, partial: boolean) =>
  partial ? `≥ ${value}` : value;

const lastValue = (values: number[]) =>
  values.length > 0 ? (values.at(-1) ?? null) : null;

export { formatCatalogCount, formatCatalogMeasure, lastValue };
