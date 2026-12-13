import { base64Decode, base64Encode } from "@bufbuild/protobuf/wire";
import { isNonEmptyString, isRecord, isUnknownArray } from "@/lib/value-guards";

const FIELD_MASK_TYPE = "google.protobuf.FieldMask";
const ANY_TYPE = "google.protobuf.Any";

interface ProtoAnyFormValue {
  typeUrl?: string;
  valueBase64?: string;
}

function anyToFormValue(value: unknown) {
  if (!isRecord(value)) {
    return undefined;
  }

  return {
    typeUrl: typeof value["typeUrl"] === "string" ? value["typeUrl"] : "",
    valueBase64:
      value["value"] instanceof Uint8Array ? base64Encode(value["value"]) : "",
  } satisfies ProtoAnyFormValue | undefined;
}

function fieldMaskToFormValue(value: unknown) {
  if (!isRecord(value)) {
    return undefined;
  }

  const { paths } = value;

  return isUnknownArray(paths) &&
    paths.every((path) => typeof path === "string")
    ? paths
    : undefined;
}

function optionalStringFormValue(value: unknown) {
  if (value === undefined) {
    return "";
  }

  if (typeof value !== "string") {
    throw new TypeError("Expected a string form value");
  }

  return value;
}

function anyFromFormValue(value: unknown) {
  if (!isRecord(value)) {
    return undefined;
  }

  const typeUrl = optionalStringFormValue(value["typeUrl"]);
  const valueBase64 = optionalStringFormValue(value["valueBase64"]);

  if (!(isNonEmptyString(typeUrl) || isNonEmptyString(valueBase64))) {
    return undefined;
  }

  return { typeUrl, value: base64Decode(valueBase64) } satisfies
    | { typeUrl: string; value: ReturnType<typeof base64Decode> }
    | undefined;
}

export {
  ANY_TYPE,
  anyFromFormValue,
  anyToFormValue,
  FIELD_MASK_TYPE,
  fieldMaskToFormValue,
  type ProtoAnyFormValue,
};
