"use client";

type MeanFilterValue = "any" | "5" | "10" | "30";

const MEAN_FILTER_OPTIONS = [
  { label: "Mean > 5 ms", threshold: 5, value: "5" },
  { label: "Mean > 10 ms", threshold: 10, value: "10" },
  { label: "Mean > 30 ms", threshold: 30, value: "30" },
] satisfies {
  label: string;
  threshold: number;
  value: Exclude<MeanFilterValue, "any">;
}[];

function meanFilterFromSelectedValues(values: string[]) {
  switch (values.at(-1)) {
    case "5":
      return "5";
    case "10":
      return "10";
    case "30":
      return "30";
    case undefined:
    default:
      return "any";
  }
}

function meanFilterThreshold(value: MeanFilterValue) {
  if (value === "any") {
    return 0;
  }

  return (
    MEAN_FILTER_OPTIONS.find((filter) => filter.value === value)?.threshold ?? 0
  );
}

export type { MeanFilterValue };

export {
  MEAN_FILTER_OPTIONS,
  meanFilterFromSelectedValues,
  meanFilterThreshold,
};
