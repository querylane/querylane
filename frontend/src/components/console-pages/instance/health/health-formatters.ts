import { timestampDate } from "@bufbuild/protobuf/wkt";

const PERCENT_MULTIPLIER = 100;

const SECONDS_PER_MINUTE = 60;

const SECONDS_PER_HOUR = 3600;

const SECONDS_PER_DAY = 86_400;

const MS_PER_SECOND = 1000;

function formatShortDuration(totalSeconds: number) {
  if (totalSeconds < SECONDS_PER_MINUTE) {
    return `${totalSeconds}s`;
  }

  if (totalSeconds < SECONDS_PER_HOUR) {
    return `${Math.floor(totalSeconds / SECONDS_PER_MINUTE)}m`;
  }

  if (totalSeconds < SECONDS_PER_DAY) {
    return `${Math.floor(totalSeconds / SECONDS_PER_HOUR)}h`;
  }

  return `${Math.floor(totalSeconds / SECONDS_PER_DAY)}d`;
}

function formatTimeAgo(
  timestamp: Parameters<typeof timestampDate>[0] | undefined
) {
  if (!timestamp) {
    return null;
  }

  try {
    const diffMs = Date.now() - timestampDate(timestamp).getTime();

    if (diffMs < 0) {
      return null;
    }

    const totalSeconds = Math.floor(diffMs / MS_PER_SECOND);

    if (totalSeconds < SECONDS_PER_MINUTE) {
      return "just now";
    }

    return `${formatShortDuration(totalSeconds)} ago`;
  } catch {
    return null;
  }
}

function formatYesNo(value: boolean) {
  return value ? "Yes" : "No";
}

export { formatShortDuration, formatTimeAgo, formatYesNo, PERCENT_MULTIPLIER };
