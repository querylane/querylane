import { fromJsonString, isMessage, toJsonString } from "@bufbuild/protobuf";
import { DurationSchema } from "@bufbuild/protobuf/wkt";
import { isNonEmptyString } from "@/lib/value-guards";

const DURATION_TYPE = "google.protobuf.Duration";

const durationToFormValue = (value: unknown) =>
  isMessage(value, DurationSchema)
    ? toJsonString(DurationSchema, value).replaceAll('"', "")
    : undefined;

const durationFromFormValue = (value: unknown) =>
  isNonEmptyString(value)
    ? fromJsonString(DurationSchema, JSON.stringify(value))
    : undefined;

export { DURATION_TYPE, durationFromFormValue, durationToFormValue };
