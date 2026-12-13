import { isRecord, isUnknownArray } from "@/lib/value-guards";

function isEmptyFormValue(value: unknown): value is undefined | null | "" {
  return value === undefined || value === null || value === "";
}

const objectHasValues: (value: Record<string, unknown>) => boolean = (value) =>
  Object.values(value).some((item) => hasFormValue(item));

const hasFormValue: (entry: unknown) => boolean = (entry) => {
  if (entry === undefined || entry === null) {
    return false;
  }

  if (typeof entry === "string") {
    return entry.trim().length > 0;
  }

  if (isUnknownArray(entry)) {
    return entry.length > 0;
  }

  return isRecord(entry) ? objectHasValues(entry) : true;
};

export { isEmptyFormValue, objectHasValues };
