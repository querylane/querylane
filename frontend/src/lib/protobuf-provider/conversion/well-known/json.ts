import type { JsonValue } from "@bufbuild/protobuf";
import { fromJson, isMessage, toJson } from "@bufbuild/protobuf";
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

const isJsonValue = (value: unknown): value is JsonValue => {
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
};

const jsonMessageToFormValue = (field: MessageField, value: unknown) => {
  if (isMessage(value, field.message)) {
    return toJson(field.message, value);
  }

  const { typeName } = field.message;

  return isJsonValue(value) &&
    (typeName === VALUE_TYPE ||
      (typeName === STRUCT_TYPE && isRecord(value)) ||
      (typeName === LIST_VALUE_TYPE && isUnknownArray(value)))
    ? structuredClone(value)
    : undefined;
};

const parseJsonMessage = (typeName: string, value: unknown) => {
  const json = typeName === STRUCT_TYPE ? (value ?? {}) : value;

  if (!isJsonValue(json)) {
    throw new TypeError("Expected a JSON form value");
  }

  switch (typeName) {
    case STRUCT_TYPE: {
      return fromJson(StructSchema, json);
    }
    case VALUE_TYPE: {
      return fromJson(ValueSchema, json);
    }
    case LIST_VALUE_TYPE: {
      return fromJson(ListValueSchema, json);
    }
    default: {
      throw new TypeError("Expected a JSON protobuf descriptor");
    }
  }
};

const jsonMessageFromFormValue = (field: MessageField, value: unknown) =>
  value === undefined
    ? undefined
    : parseJsonMessage(field.message.typeName, value);

export {
  isJsonValue,
  jsonMessageFromFormValue,
  jsonMessageToFormValue,
  LIST_VALUE_TYPE,
  STRUCT_TYPE,
  VALUE_TYPE,
};
