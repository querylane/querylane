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

const meanFilterFromSelectedValues = (values: string[]) => {
  const selected = values.at(-1);

  return (
    MEAN_FILTER_OPTIONS.find((option) => option.value === selected)?.value ??
    "any"
  );
};

const meanFilterThreshold = (value: MeanFilterValue) => {
  if (value === "any") {
    return 0;
  }

  return (
    MEAN_FILTER_OPTIONS.find((filter) => filter.value === value)?.threshold ?? 0
  );
};

export type { MeanFilterValue };

export {
  MEAN_FILTER_OPTIONS,
  meanFilterFromSelectedValues,
  meanFilterThreshold,
};
