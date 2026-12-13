import { ScalarType } from "@bufbuild/protobuf";
import { base64Decode, base64Encode } from "@bufbuild/protobuf/wire";
import { isEmptyFormValue } from "./presence.js";

function is64BitScalar(scalar: ScalarType | undefined) {
  return (
    scalar === ScalarType.INT64 ||
    scalar === ScalarType.UINT64 ||
    scalar === ScalarType.SINT64 ||
    scalar === ScalarType.FIXED64 ||
    scalar === ScalarType.SFIXED64
  );
}

function scalarToFormValue(scalar: ScalarType | undefined, value: unknown) {
  if (scalar === ScalarType.BYTES) {
    return value instanceof Uint8Array ? base64Encode(value) : undefined;
  }

  if (is64BitScalar(scalar)) {
    return typeof value === "bigint" ? value.toString() : (value ?? undefined);
  }

  return value;
}

function normalizeBooleanValue(value: unknown) {
  if (isEmptyFormValue(value)) {
    return undefined;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  return Boolean(value);
}

function normalizeNumberValue(value: unknown) {
  if (isEmptyFormValue(value)) {
    return undefined;
  }

  if (typeof value === "number") {
    return Number.isNaN(value) ? undefined : value;
  }

  const parsed = Number(value);

  return Number.isNaN(parsed) ? undefined : parsed;
}

function normalizeFloatingPointValue(value: unknown) {
  if (isEmptyFormValue(value)) {
    return undefined;
  }

  if (typeof value === "number") {
    return value;
  }

  if (value === "NaN") {
    return Number.NaN;
  }

  const parsed = Number(value);

  return Number.isNaN(parsed) ? undefined : parsed;
}

function normalizeBigIntValue(value: unknown) {
  if (isEmptyFormValue(value)) {
    return undefined;
  }

  if (typeof value === "bigint") {
    return value;
  }

  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }

  if (typeof value === "string") {
    try {
      return BigInt(value);
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function mapKeyText(value: unknown) {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  throw new TypeError("Expected a scalar map key");
}

function scalarString(value: unknown) {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  throw new TypeError("Expected a scalar string form value");
}

function normalizeBytesValue(value: unknown) {
  if (typeof value === "string") {
    return base64Decode(value);
  }

  return value instanceof Uint8Array ? value : undefined;
}

function normalizeScalarValue(scalar: ScalarType | undefined, value: unknown) {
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
}

export {
  is64BitScalar,
  mapKeyText,
  normalizeBigIntValue,
  normalizeNumberValue,
  normalizeScalarValue,
  scalarToFormValue,
};
