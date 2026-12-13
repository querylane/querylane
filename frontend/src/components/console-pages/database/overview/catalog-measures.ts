function formatCatalogCount(count: number, partial: boolean) {
  return `${count.toLocaleString()}${partial ? "+" : ""}`;
}

function formatCatalogMeasure(value: string, partial: boolean) {
  return partial ? `≥ ${value}` : value;
}

function lastValue(values: number[]) {
  return values.length > 0 ? (values.at(-1) ?? null) : null;
}

export { formatCatalogCount, formatCatalogMeasure, lastValue };
