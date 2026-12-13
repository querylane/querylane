import {
  fromJson,
  isMessage,
  type JsonValue,
  toJson,
} from "@bufbuild/protobuf";
import {
  ListValueSchema,
  StructSchema,
  ValueSchema,
} from "@bufbuild/protobuf/wkt";
import { isRecord, isUnknownArray } from "@/lib/value-guards";
import type { MessageField } from "../../descriptor-utils.js";

const STRUCT_TYPE = "google.protobuf.Struct";
const VALUE_TYPE = "google.protobuf.Value";
const LIST_VALUE_TYPE = "google.protobuf.ListValue";

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }

  if (typeof value === "number") {
    return Number.isFinite(value);
  }

  if (isUnknownArray(value)) {
    return value.every((item) => isJsonValue(item));
  }

  return (
    isRecord(value) && Object.values(value).every((item) => isJsonValue(item))
  );
}

function jsonMessageToFormValue(field: MessageField, value: unknown) {
  if (isMessage(value, field.message)) {
    return toJson(field.message, value);
  }

  if (!isJsonValue(value)) {
    return undefined;
  }

  switch (field.message.typeName) {
    case STRUCT_TYPE:
      return isRecord(value) ? structuredClone(value) : undefined;
    case VALUE_TYPE:
      return structuredClone(value);
    case LIST_VALUE_TYPE:
      return isUnknownArray(value) ? structuredClone(value) : undefined;
    default:
      return undefined;
  }
}

function jsonMessageFromFormValue(field: MessageField, value: unknown) {
  if (value === undefined) {
    return undefined;
  }

  const json = field.message.typeName === STRUCT_TYPE ? (value ?? {}) : value;

  if (!isJsonValue(json)) {
    throw new TypeError("Expected a JSON form value");
  }

  switch (field.message.typeName) {
    case STRUCT_TYPE:
      return fromJson(StructSchema, json);
    case VALUE_TYPE:
      return fromJson(ValueSchema, json);
    case LIST_VALUE_TYPE:
      return fromJson(ListValueSchema, json);
    default:
      throw new TypeError("Expected a JSON protobuf descriptor");
  }
}

export {
  isJsonValue,
  jsonMessageFromFormValue,
  jsonMessageToFormValue,
  LIST_VALUE_TYPE,
  STRUCT_TYPE,
  VALUE_TYPE,
};
