import type { Duration, Timestamp } from "@bufbuild/protobuf/wkt";

const MS_PER_SECOND = 1000;

const NANOS_PER_MS = 1_000_000;

const SECONDS_PER_HOUR = 3600;

const HOURS_PER_DAY = 24;

const timestampToMs = (timestamp: Timestamp | undefined) => {
  if (!timestamp) {
    return 0;
  }

  return (
    Number(timestamp.seconds) * MS_PER_SECOND + timestamp.nanos / NANOS_PER_MS
  );
};

const durationToMs = (duration: Duration | undefined) => {
  if (!duration) {
    return 0;
  }

  return (
    Number(duration.seconds) * MS_PER_SECOND + duration.nanos / NANOS_PER_MS
  );
};

const toTimestampInit = (ms: number) =>
  ({
    nanos: 0,
    seconds: BigInt(Math.floor(ms / MS_PER_SECOND)),
  }) satisfies { seconds: bigint; nanos: number };

export {
  durationToMs,
  HOURS_PER_DAY,
  MS_PER_SECOND,
  SECONDS_PER_HOUR,
  timestampToMs,
  toTimestampInit,
};
