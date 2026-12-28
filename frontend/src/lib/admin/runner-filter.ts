/**
 * Background runners the backend schedules today. Static because the set
 * changes only with backend releases; the job queue's runner filter builds
 * an AIP-160 expression from these names.
 */
export const KNOWN_RUNNER_NAMES = [
  "instance_connectivity",
  "probe_connections",
  "probe_cache",
  "probe_storage",
  "probe_io",
  "probe_vacuum",
  "sample_retention",
] as const;

export const ALL_RUNNERS_FILTER_VALUE = "all";

export const buildRunnerFilter = (runnerName: string) => {
  if (!runnerName || runnerName === ALL_RUNNERS_FILTER_VALUE) {
    return "";
  }

  return `runner_name = "${runnerName}"`;
};
