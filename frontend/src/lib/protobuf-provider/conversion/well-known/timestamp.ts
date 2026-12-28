import type { MessageShape } from "@bufbuild/protobuf";
import { isMessage } from "@bufbuild/protobuf";
import {
  TimestampSchema,
  timestampDate,
  timestampFromDate,
} from "@bufbuild/protobuf/wkt";
import type { FormValues } from "@/lib/core/field-model";
import { isNonEmptyString } from "@/lib/value-guards";

const TIMESTAMP_TYPE = "google.protobuf.Timestamp";

const NANOSECOND_DIGITS = 9;
const NANOSECONDS_PER_MILLISECOND = 1_000_000;
const MILLISECOND_DIGITS = 3;

const TRAILING_FRACTION_ZEROES = /0+$/u;
const TIMESTAMP_FRACTION = /\.(?<capture1>\d{1,9})/u;

const formatDateTimeLocal = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  const seconds = String(date.getSeconds()).padStart(2, "0");

  const fraction = date.getMilliseconds()
    ? `.${String(date.getMilliseconds()).padStart(MILLISECOND_DIGITS, "0").replace(TRAILING_FRACTION_ZEROES, "")}`
    : "";

  const secondsSuffix =
    date.getSeconds() || fraction ? `:${seconds}${fraction}` : "";

  return `${year}-${month}-${day}T${hours}:${minutes}${secondsSuffix}`;
};

const toDateTimeLocalValue = (
  timestamp: MessageShape<typeof TimestampSchema> | undefined
) => {
  const date = timestamp
    ? timestampDate({
        ...timestamp,
        nanos:
          Math.floor(timestamp.nanos / NANOSECONDS_PER_MILLISECOND) *
          NANOSECONDS_PER_MILLISECOND,
      })
    : null;

  return date && !Number.isNaN(date.getTime())
    ? formatDateTimeLocal(date)
    : undefined;
};

const parseDateTimeLocal = (value: string) => {
  const timestamp = timestampFromDate(new Date(value));
  const fraction = TIMESTAMP_FRACTION.exec(value)?.[1];

  if (isNonEmptyString(fraction)) {
    timestamp.nanos = Number(fraction.padEnd(NANOSECOND_DIGITS, "0"));
  }

  return timestamp;
};

const timestampFromFormValue = (value: unknown) =>
  isNonEmptyString(value) ? parseDateTimeLocal(value) : undefined;

const preserveTimestampSourcePrecision = (
  target: FormValues,
  source: FormValues
) => {
  if (
    isMessage(target, TimestampSchema) &&
    isMessage(source, TimestampSchema) &&
    target.nanos % NANOSECONDS_PER_MILLISECOND === 0
  ) {
    const sourceValue = toDateTimeLocalValue(source);

    if (
      sourceValue !== undefined &&
      sourceValue !== "" &&
      sourceValue === toDateTimeLocalValue(target)
    ) {
      target.seconds = source.seconds;
      target.nanos = source.nanos;
    }
  }
};

export {
  preserveTimestampSourcePrecision,
  TIMESTAMP_TYPE,
  timestampFromFormValue,
  toDateTimeLocalValue,
};
