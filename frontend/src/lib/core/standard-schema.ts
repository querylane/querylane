import type { StandardSchemaV1 } from "@standard-schema/spec";
import { isRecord } from "@/lib/value-guards";

export type { StandardSchemaV1 } from "@standard-schema/spec";

export const isStandardSchema = (value: unknown): value is StandardSchemaV1 => {
  if (
    (typeof value !== "object" && typeof value !== "function") ||
    value === null
  ) {
    return false;
  }

  if (!("~standard" in value)) {
    return false;
  }

  const marker = value["~standard"];

  if (!isRecord(marker)) {
    return false;
  }

  const { version, vendor, validate } = marker;

  return (
    version === 1 &&
    typeof vendor === "string" &&
    typeof validate === "function"
  );
};
