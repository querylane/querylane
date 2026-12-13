import {
  type DescField,
  type DescMessage,
  ScalarType,
} from "@bufbuild/protobuf";
import { base64Decode } from "@bufbuild/protobuf/wire";
import { isWrapperDesc } from "@bufbuild/protobuf/wkt";
import type { FormValues } from "@/lib/core/field-model";
import { isNonEmptyString, isRecord, isUnknownArray } from "@/lib/value-guards";
import { isEmptyFormValue } from "../conversion/presence.js";
import {
  mapKeyText,
  normalizeBigIntValue,
  normalizeNumberValue,
} from "../conversion/scalar.js";
import {
  DURATION_TYPE,
  durationFromFormValue,
} from "../conversion/well-known/duration.js";
import { ANY_TYPE } from "../conversion/well-known/opaque.js";
import { usesSpecialFormRepresentation } from "../conversion/well-known/representation.js";
import { TIMESTAMP_TYPE } from "../conversion/well-known/timestamp.js";
import type { ListField, MapField } from "../descriptor-utils.js";
import type { NormalizedProtoIssue } from "./issue.js";

const SIGNED_32_SCALARS = new Set([
  ScalarType.INT32,
  ScalarType.SINT32,
  ScalarType.SFIXED32,
]);

const UNSIGNED_32_SCALARS = new Set([ScalarType.UINT32, ScalarType.FIXED32]);

const SIGNED_64_SCALARS = new Set([
  ScalarType.INT64,
  ScalarType.SINT64,
  ScalarType.SFIXED64,
]);

const UNSIGNED_64_SCALARS = new Set([ScalarType.UINT64, ScalarType.FIXED64]);
const SIGNED_32_MIN = -2_147_483_648;
const SIGNED_32_MAX = 2_147_483_647;
const UNSIGNED_32_MAX = 4_294_967_295;
const SIGNED_64_MIN = -9_223_372_036_854_775_808n;
const SIGNED_64_MAX = 9_223_372_036_854_775_807n;
const UNSIGNED_64_MAX = 18_446_744_073_709_551_615n;

function integerConversionIssue(value: unknown, min: number, max: number) {
  const numeric = normalizeNumberValue(value);

  return (
    numeric === undefined ||
    !Number.isInteger(numeric) ||
    numeric < min ||
    numeric > max
  );
}

function bigintConversionIssue(value: unknown, min: bigint, max: bigint) {
  const numeric = normalizeBigIntValue(value);

  return numeric === undefined || numeric < min || numeric > max;
}

function getScalarConversionIssue(
  scalar: ScalarType | undefined,
  value: unknown
) {
  if (isEmptyFormValue(value)) {
    return undefined;
  }

  if (scalar === undefined) {
    throw new TypeError("Missing protobuf scalar type");
  }

  if (
    SIGNED_32_SCALARS.has(scalar) &&
    integerConversionIssue(value, SIGNED_32_MIN, SIGNED_32_MAX)
  ) {
    return "Enter a signed 32-bit integer.";
  }

  if (
    UNSIGNED_32_SCALARS.has(scalar) &&
    integerConversionIssue(value, 0, UNSIGNED_32_MAX)
  ) {
    return "Enter an unsigned 32-bit integer.";
  }

  if (
    SIGNED_64_SCALARS.has(scalar) &&
    bigintConversionIssue(value, SIGNED_64_MIN, SIGNED_64_MAX)
  ) {
    return "Enter a signed 64-bit integer.";
  }

  if (
    UNSIGNED_64_SCALARS.has(scalar) &&
    bigintConversionIssue(value, 0n, UNSIGNED_64_MAX)
  ) {
    return "Enter an unsigned 64-bit integer.";
  }

  return undefined;
}

function durationConversionIssue(value: unknown) {
  if (typeof value !== "string") {
    return "Enter a valid duration.";
  }

  try {
    durationFromFormValue(value);

    return undefined;
  } catch {
    return "Enter a valid duration.";
  }
}

function getMessageConversionIssue(desc: DescMessage, value: unknown) {
  if (isEmptyFormValue(value)) {
    return undefined;
  }

  if (desc.typeName === TIMESTAMP_TYPE) {
    return typeof value === "string" && !Number.isNaN(new Date(value).getTime())
      ? undefined
      : "Enter a valid date and time.";
  }

  if (desc.typeName === DURATION_TYPE) {
    return durationConversionIssue(value);
  }

  if (desc.typeName !== ANY_TYPE || !isRecord(value)) {
    return undefined;
  }

  return anyConversionIssue(value);
}

function anyConversionIssue(value: FormValues) {
  const { valueBase64 } = value;

  if (valueBase64 === undefined || valueBase64 === "") {
    return undefined;
  }

  if (typeof valueBase64 !== "string") {
    return "Enter valid base64 data.";
  }

  try {
    base64Decode(valueBase64);
  } catch {
    return "Enter valid base64 data.";
  }

  return undefined;
}

function getMapConversionIssue(value: unknown) {
  if (!isUnknownArray(value)) {
    return undefined;
  }

  const keys = value.flatMap((entry) => {
    if (!isRecord(entry)) {
      return [];
    }

    const { key } = entry;

    return key === undefined || key === null || key === ""
      ? []
      : [mapKeyText(key)];
  });

  return new Set(keys).size === keys.length
    ? undefined
    : "Map keys must be unique.";
}

function conversionIssue(
  message: string | undefined,
  path: (string | number)[]
) {
  return isNonEmptyString(message) ? [{ message, path }] : [];
}

const getMessageValueConversionIssues: (
  desc: DescMessage,
  value: unknown,
  path: (string | number)[]
) => NormalizedProtoIssue[] = (desc, value, path) => {
  if (isWrapperDesc(desc)) {
    return conversionIssue(
      getScalarConversionIssue(desc.fields[0]?.scalar, value),
      path
    );
  }

  const message = getMessageConversionIssue(desc, value);

  if (!usesSpecialFormRepresentation(desc.typeName) && isRecord(value)) {
    return getFormConversionIssues(desc, value, path);
  }

  return conversionIssue(message, path);
};

function getElementConversionIssues(
  field: ListField | MapField,
  value: unknown,
  path: (string | number)[]
) {
  if (field.scalar !== undefined) {
    return conversionIssue(getScalarConversionIssue(field.scalar, value), path);
  }

  return field.message
    ? getMessageValueConversionIssues(field.message, value, path)
    : [];
}

function getMapValueConversionIssues(
  field: MapField,
  value: unknown,
  path: (string | number)[]
) {
  const issues = conversionIssue(getMapConversionIssue(value), path);

  if (isUnknownArray(value)) {
    return [
      ...issues,
      ...value.flatMap((entry, index) =>
        isRecord(entry)
          ? getElementConversionIssues(field, entry["value"], [
              ...path,
              index,
              "value",
            ])
          : []
      ),
    ] satisfies NormalizedProtoIssue[];
  }

  return isRecord(value)
    ? [
        ...issues,
        ...Object.entries(value).flatMap(([key, entry]) =>
          getElementConversionIssues(field, entry, [...path, key])
        ),
      ]
    : issues;
}

const getFieldConversionIssues: (
  field: DescField,
  value: unknown,
  path: (string | number)[]
) => NormalizedProtoIssue[] = (field, value, path) => {
  switch (field.fieldKind) {
    case "scalar":
      return conversionIssue(
        getScalarConversionIssue(field.scalar, value),
        path
      );
    case "enum":
      return [];
    case "message":
      return getMessageValueConversionIssues(field.message, value, path);
    case "list":
      return isUnknownArray(value)
        ? value.flatMap((entry, index) =>
            getElementConversionIssues(field, entry, [...path, index])
          )
        : [];
    case "map":
      return getMapValueConversionIssues(field, value, path);
    default:
      return field satisfies never;
  }
};

const getFormConversionIssues: (
  desc: DescMessage,
  values: Record<string, unknown>,
  path?: (string | number)[]
) => NormalizedProtoIssue[] = (desc, values, path = []) =>
  desc.members.flatMap((member) => {
    if (member.kind === "oneof") {
      const selection = values[member.localName];

      if (!isRecord(selection)) {
        return [];
      }

      const selected = member.fields.find(
        (field) => field.localName === selection["case"]
      );

      return selected
        ? getFieldConversionIssues(selected, selection["value"], [
            ...path,
            member.localName,
            "value",
          ])
        : [];
    }

    return getFieldConversionIssues(member, values[member.localName], [
      ...path,
      member.localName,
    ]);
  });

export { getFormConversionIssues };
