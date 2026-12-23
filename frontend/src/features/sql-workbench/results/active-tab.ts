type ResultsTab = "messages" | "plan" | "results";

const parseResultsTab = (value: unknown) =>
  value === "messages" || value === "plan" ? value : "results";

export type { ResultsTab };

export { parseResultsTab };
