import { fromJsonString, isMessage, toJsonString } from "@bufbuild/protobuf";
import { DurationSchema } from "@bufbuild/protobuf/wkt";
import { isNonEmptyString } from "@/lib/value-guards";

const DURATION_TYPE = "google.protobuf.Duration";

function durationToFormValue(value: unknown) {
  return isMessage(value, DurationSchema)
    ? toJsonString(DurationSchema, value).replaceAll('"', "")
    : undefined;
}

function durationFromFormValue(value: unknown) {
  return isNonEmptyString(value)
    ? fromJsonString(DurationSchema, JSON.stringify(value))
    : undefined;
}

export { DURATION_TYPE, durationFromFormValue, durationToFormValue };
