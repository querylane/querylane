import { ScalarType } from "@bufbuild/protobuf";
import { base64Decode, base64Encode } from "@bufbuild/protobuf/wire";
import { isEmptyFormValue } from "./presence.js";

const is64BitScalar = (scalar: ScalarType | undefined) =>
  scalar === ScalarType.INT64 ||
  scalar === ScalarType.UINT64 ||
  scalar === ScalarType.SINT64 ||
  scalar === ScalarType.FIXED64 ||
  scalar === ScalarType.SFIXED64;

const scalarToFormValue = (scalar: ScalarType | undefined, value: unknown) => {
  if (scalar === ScalarType.BYTES) {
    return value instanceof Uint8Array ? base64Encode(value) : undefined;
  }

  if (is64BitScalar(scalar)) {
    return typeof value === "bigint" ? value.toString() : (value ?? undefined);
  }

  return value;
};

const normalizeBooleanValue = (value: unknown) =>
  isEmptyFormValue(value) ? undefined : value !== "false" && Boolean(value);

const normalizeNumberValue = (value: unknown) => {
  const parsed = isEmptyFormValue(value) ? Number.NaN : Number(value);

  return Number.isNaN(parsed) ? undefined : parsed;
};

const normalizeFloatingPointValue = (value: unknown) => {
  if (typeof value === "number") {
    return value;
  }

  if (value === "NaN") {
    return Number.NaN;
  }

  return normalizeNumberValue(value);
};

const parseBigInt = (value: string) => {
  let parsed: bigint | undefined;

  try {
    parsed = BigInt(value);
  } catch {
    parsed = undefined;
  }

  return parsed;
};

const normalizeBigIntValue = (value: unknown) => {
  if (typeof value === "bigint") {
    return value;
  }

  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }

  return typeof value === "string" && value !== ""
    ? parseBigInt(value)
    : undefined;
};

const mapKeyText = (value: unknown) => {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  throw new TypeError("Expected a scalar map key");
};

const scalarString = (value: unknown) => {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  throw new TypeError("Expected a scalar string form value");
};

const normalizeBytesValue = (value: unknown) => {
  if (typeof value === "string") {
    return base64Decode(value);
  }

  return value instanceof Uint8Array ? value : undefined;
};

const normalizeScalarValue = (
  scalar: ScalarType | undefined,
  value: unknown
) => {
  if (scalar === ScalarType.STRING) {
    return value === undefined || value === null
      ? undefined
      : scalarString(value);
  }

  if (scalar === ScalarType.BOOL) {
    return normalizeBooleanValue(value);
  }

  if (scalar === ScalarType.BYTES) {
    return normalizeBytesValue(value);
  }

  if (scalar === ScalarType.FLOAT || scalar === ScalarType.DOUBLE) {
    return normalizeFloatingPointValue(value);
  }

  if (is64BitScalar(scalar)) {
    return normalizeBigIntValue(value);
  }

  return normalizeNumberValue(value);
};

export {
  is64BitScalar,
  mapKeyText,
  normalizeBigIntValue,
  normalizeNumberValue,
  normalizeScalarValue,
  scalarToFormValue,
};
