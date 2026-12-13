import {
  create,
  type DescField,
  type DescMessage,
  type DescOneof,
  type MessageInitShape,
  type MessageShape,
  ScalarType,
} from "@bufbuild/protobuf";
import { isWrapperDesc } from "@bufbuild/protobuf/wkt";
import type { FormValues } from "@/lib/core/field-model";
import { isNonEmptyString, isRecord, isUnknownArray } from "@/lib/value-guards";
import {
  type ListField,
  type MapField,
  type MessageField,
  tracksPresence,
} from "../descriptor-utils.js";
import type { ProtoConversionOptions } from "./options.js";
import { objectHasValues } from "./presence.js";
import { mapKeyText, normalizeScalarValue } from "./scalar.js";
import { preserveMessageUnknownFields } from "./source.js";
import { DURATION_TYPE, durationFromFormValue } from "./well-known/duration.js";
import {
  jsonMessageFromFormValue,
  LIST_VALUE_TYPE,
  STRUCT_TYPE,
  VALUE_TYPE,
} from "./well-known/json.js";
import {
  ANY_TYPE,
  anyFromFormValue,
  FIELD_MASK_TYPE,
} from "./well-known/opaque.js";
import {
  TIMESTAMP_TYPE,
  timestampFromFormValue,
} from "./well-known/timestamp.js";

function normalizeMessageFieldValue({
  field,
  value,
  options,
  path,
}: {
  field: MessageField;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  if (isWrapperDesc(field.message)) {
    return normalizeScalarValue(field.message.fields[0]?.scalar, value);
  }

  switch (field.message.typeName) {
    case TIMESTAMP_TYPE:
      return timestampFromFormValue(value);
    case DURATION_TYPE:
      return durationFromFormValue(value);
    case FIELD_MASK_TYPE:
      return isUnknownArray(value) && value.length > 0
        ? {
            paths: value.filter(
              (entry): entry is string => typeof entry === "string"
            ),
          }
        : undefined;
    case STRUCT_TYPE:
    case VALUE_TYPE:
    case LIST_VALUE_TYPE:
      return jsonMessageFromFormValue(field, value);
    case ANY_TYPE:
      return anyFromFormValue(value);
    default:
      return nestedMessageFromFormValue({ field, value, options, path });
  }
}

function nestedMessageFromFormValue({
  field,
  value,
  options,
  path,
}: {
  field: MessageField;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  const nested = isRecord(value)
    ? messageToProtoInit({ desc: field.message, value, options, path })
    : undefined;

  if (nested && objectHasValues(nested)) {
    return nested;
  }

  return tracksPresence(field) ? undefined : nested;
}

function listItemToProtoValue({
  field,
  value,
  options,
  path,
}: {
  field: ListField;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  if (field.listKind === "scalar") {
    return normalizeScalarValue(field.scalar, value);
  }

  if (field.listKind === "enum") {
    return value === undefined || value === "" ? undefined : Number(value);
  }

  if (isWrapperDesc(field.message)) {
    return value;
  }

  return isRecord(value)
    ? messageToProtoInit({ desc: field.message, value, options, path })
    : undefined;
}

function mapValueToProtoValue({
  field,
  value,
  options,
  path,
}: {
  field: MapField;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  if (field.mapKind === "scalar") {
    return normalizeScalarValue(field.scalar, value);
  }

  if (field.mapKind === "enum") {
    return value === undefined || value === "" ? undefined : Number(value);
  }

  if (isWrapperDesc(field.message)) {
    return value;
  }

  return isRecord(value)
    ? messageToProtoInit({ desc: field.message, value, options, path })
    : undefined;
}

function repeatedListEntries({
  field,
  value,
  options,
  path,
}: {
  field: ListField;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  if (!isUnknownArray(value)) {
    return [] satisfies unknown[];
  }

  const policy = options.emptyRepeatedStringPolicies?.[path.join(".")];

  if (
    field.listKind !== "scalar" ||
    field.scalar !== ScalarType.STRING ||
    policy === "preserve"
  ) {
    return value;
  }

  return value.filter(
    (entry) => typeof entry !== "string" || entry.trim().length > 0
  );
}

function fieldToProtoValue({
  field,
  value,
  options,
  path,
}: {
  field: DescField;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  switch (field.fieldKind) {
    case "scalar":
      return normalizeScalarValue(field.scalar, value);
    case "enum":
      return value === undefined || value === "" ? undefined : Number(value);
    case "message":
      return normalizeMessageFieldValue({ field, value, options, path });
    case "list":
      return repeatedListEntries({ field, value, options, path }).map((entry) =>
        listItemToProtoValue({ field, value: entry, options, path })
      );
    case "map": {
      const entries = isRecord(value)
        ? Object.entries(value).map(([key, mapValue]) => ({
            key,
            value: mapValue,
          }))
        : value;

      return isUnknownArray(entries)
        ? Object.fromEntries(
            entries
              .map((entry) => {
                if (!isRecord(entry)) {
                  return null;
                }

                const mapKey = entry["key"];

                if (mapKey === undefined || mapKey === null || mapKey === "") {
                  return null;
                }

                return [
                  mapKeyText(mapKey),
                  mapValueToProtoValue({
                    field,
                    value: entry["value"],
                    options,
                    path,
                  }),
                ] as const;
              })
              .filter(
                (entry): entry is readonly [string, unknown] => entry !== null
              )
          )
        : {};
    }
    default:
      return value;
  }
}

function oneofToProtoInit({
  member,
  value,
  options,
  path,
}: {
  member: DescOneof;
  value: unknown;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  if (!(isRecord(value) && isNonEmptyString(value["case"]))) {
    return undefined;
  }

  const field = member.fields.find(
    (candidate) => candidate.localName === value["case"]
  );

  if (!field) {
    return undefined;
  }

  return {
    case: value["case"],
    value: fieldToProtoValue({
      field,
      value: value["value"],
      options,
      path: [...path, member.localName, field.localName],
    }),
  } satisfies { case: string; value: unknown } | undefined;
}

function messageToProtoInit({
  desc,
  value,
  options,
  path,
}: {
  desc: DescMessage;
  value: FormValues;
  options: ProtoConversionOptions;
  path: readonly string[];
}) {
  const result: Record<string, unknown> = {};

  for (const member of desc.members) {
    if (member.kind === "oneof") {
      const normalized = oneofToProtoInit({
        member,
        value: value[member.localName],
        options,
        path,
      });

      if (normalized) {
        result[member.localName] = normalized;
      }

      continue;
    }

    const normalized = fieldToProtoValue({
      field: member,
      value: value[member.localName],
      options,
      path: [...path, member.localName],
    });

    if (normalized === undefined && tracksPresence(member)) {
      continue;
    }

    result[member.localName] = normalized;
  }

  return result;
}

function formValuesToProtoInit<Desc extends DescMessage>(
  desc: Desc,
  values: Record<string, unknown>,
  options?: ProtoConversionOptions
): MessageInitShape<Desc>;
function formValuesToProtoInit(
  desc: DescMessage,
  values: Record<string, unknown>,
  options: ProtoConversionOptions = {}
) {
  return messageToProtoInit({ desc, value: values, options, path: [] });
}

function formValuesToProto<Desc extends DescMessage>({
  desc,
  values,
  source,
  options = {},
}: {
  desc: Desc;
  values: Record<string, unknown>;
  source?: MessageShape<Desc> | undefined;
  options?: ProtoConversionOptions;
}) {
  const message = create(desc, formValuesToProtoInit(desc, values, options));

  if (source) {
    preserveMessageUnknownFields({
      desc,
      target: message,
      source,
      preserveTimestampPrecision: true,
    });
  }

  return message;
}

export { formValuesToProto, formValuesToProtoInit };
