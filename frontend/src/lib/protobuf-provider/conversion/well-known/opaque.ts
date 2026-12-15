import { base64Decode, base64Encode } from "@bufbuild/protobuf/wire";
import { isNonEmptyString, isRecord, isUnknownArray } from "@/lib/value-guards";

const FIELD_MASK_TYPE = "google.protobuf.FieldMask";
const ANY_TYPE = "google.protobuf.Any";

interface ProtoAnyFormValue {
  typeUrl?: string;
  valueBase64?: string;
}

const anyToFormValue = (value: unknown) => {
  const record = isRecord(value) ? value : undefined;
  const { typeUrl, value: bytes } = record ?? {};

  return record
    ? ({
        typeUrl: typeof typeUrl === "string" ? typeUrl : "",
        valueBase64: bytes instanceof Uint8Array ? base64Encode(bytes) : "",
      } satisfies ProtoAnyFormValue)
    : undefined;
};

const fieldMaskToFormValue = (value: unknown) => {
  const { paths } = isRecord(value) ? value : {};

  return isUnknownArray(paths) &&
    paths.every((path) => typeof path === "string")
    ? paths
    : undefined;
};

const optionalStringFormValue = (value: unknown) => {
  if (value === undefined) {
    return "";
  }

  if (typeof value !== "string") {
    throw new TypeError("Expected a string form value");
  }

  return value;
};

const anyFromFormValue = (value: unknown) => {
  const { typeUrl: rawTypeUrl, valueBase64: rawValueBase64 } = isRecord(value)
    ? value
    : {};

  const typeUrl = optionalStringFormValue(rawTypeUrl);
  const valueBase64 = optionalStringFormValue(rawValueBase64);

  return isNonEmptyString(typeUrl) || isNonEmptyString(valueBase64)
    ? { typeUrl, value: base64Decode(valueBase64) }
    : undefined;
};

export {
  ANY_TYPE,
  anyFromFormValue,
  anyToFormValue,
  FIELD_MASK_TYPE,
  fieldMaskToFormValue,
  type ProtoAnyFormValue,
};
