import type {
  DescField,
  DescMessage,
  DescOneof,
  MessageShape,
} from "@bufbuild/protobuf";
import { create, isMessage, ScalarType } from "@bufbuild/protobuf";
import { isWrapperDesc, TimestampSchema } from "@bufbuild/protobuf/wkt";
import { isNonEmptyString, isRecord, isUnknownArray } from "@/lib/value-guards";
import type { ListField, MapField, MessageField } from "../descriptor-utils.js";
import type { ProtoFormShape } from "../form-values.js";
import { is64BitScalar, scalarToFormValue } from "./scalar.js";
import { DURATION_TYPE, durationToFormValue } from "./well-known/duration.js";
import {
  jsonMessageToFormValue,
  LIST_VALUE_TYPE,
  STRUCT_TYPE,
  VALUE_TYPE,
} from "./well-known/json.js";
import {
  ANY_TYPE,
  anyToFormValue,
  FIELD_MASK_TYPE,
  fieldMaskToFormValue,
} from "./well-known/opaque.js";
import {
  TIMESTAMP_TYPE,
  toDateTimeLocalValue,
} from "./well-known/timestamp.js";

interface ProtoMapFormEntry {
  key: unknown;
  value: unknown;
}

const messageFieldToFormValue = (field: MessageField, value: unknown) => {
  if (isWrapperDesc(field.message)) {
    return scalarToFormValue(
      field.message.fields[0]?.scalar,
      value ?? undefined
    );
  }

  switch (field.message.typeName) {
    case TIMESTAMP_TYPE: {
      return toDateTimeLocalValue(
        isMessage(value, TimestampSchema) ? value : undefined
      );
    }
    case DURATION_TYPE: {
      return durationToFormValue(value);
    }
    case FIELD_MASK_TYPE: {
      return fieldMaskToFormValue(value);
    }
    case STRUCT_TYPE:
    case VALUE_TYPE:
    case LIST_VALUE_TYPE: {
      return jsonMessageToFormValue(field, value);
    }
    case ANY_TYPE: {
      return anyToFormValue(value);
    }
    default: {
      return isRecord(value)
        ? messageToFormValues(field.message, value)
        : undefined;
    }
  }
};

const fieldToFormValue = (field: DescField, value: unknown) => {
  switch (field.fieldKind) {
    case "scalar": {
      return scalarToFormValue(field.scalar, value);
    }
    case "enum": {
      return value;
    }
    case "message": {
      return messageFieldToFormValue(field, value);
    }
    case "list": {
      return isUnknownArray(value)
        ? value.map((item) => listItemToFormValue(field, item))
        : [];
    }
    case "map": {
      return isRecord(value)
        ? Object.entries(value).map(
            ([key, entryValue]) =>
              ({
                key: mapKeyToFormValue(field, key),
                value: mapValueToFormValue(field, entryValue),
              }) satisfies ProtoMapFormEntry
          )
        : [];
    }
    default: {
      return field satisfies never;
    }
  }
};

const listItemToFormValue = (field: ListField, value: unknown) => {
  if (value === null) {
    return null;
  }

  const hasValue = Boolean(value);

  if (field.listKind === "message" && hasValue) {
    if (isWrapperDesc(field.message)) {
      return value;
    }

    return messageToFormValues(field.message, value);
  }

  return field.listKind === "scalar"
    ? scalarToFormValue(field.scalar, value)
    : value;
};

const mapValueToFormValue = (field: MapField, value: unknown) => {
  if (value === null) {
    return null;
  }

  const hasValue = Boolean(value);

  if (field.mapKind === "message" && hasValue) {
    if (isWrapperDesc(field.message)) {
      return value;
    }

    return messageToFormValues(field.message, value);
  }

  return field.mapKind === "scalar"
    ? scalarToFormValue(field.scalar, value)
    : value;
};

const mapKeyToFormValue = (field: MapField, key: string) => {
  if (field.mapKey === ScalarType.BOOL) {
    return key === "true";
  }

  if (is64BitScalar(field.mapKey) || field.mapKey === ScalarType.STRING) {
    return key;
  }

  return Number(key);
};

const oneofToFormValue = (member: DescOneof, value: unknown) => {
  const selection = isRecord(value) ? value : {};
  const { case: selectedCase } = selection;

  if (!isNonEmptyString(selectedCase)) {
    return { case: undefined, value: undefined };
  }

  const activeField = member.fields.find(
    (field) => field.localName === selectedCase
  );

  const { value: selectedValue } = selection;

  return {
    case: selectedCase,
    value: activeField
      ? fieldToFormValue(activeField, selectedValue)
      : selectedValue,
  };
};

const messageToFormValues = (desc: DescMessage, value: unknown) => {
  if (!isRecord(value)) {
    return {} satisfies Record<string, unknown>;
  }

  const result: Record<string, unknown> = {};

  for (const member of desc.members) {
    if (member.kind === "oneof") {
      result[member.localName] = oneofToFormValue(
        member,
        value[member.localName]
      );

      continue;
    }

    result[member.localName] = fieldToFormValue(
      member,
      value[member.localName]
    );
  }

  return result;
};

function protoToFormValues<Desc extends DescMessage>(
  desc: Desc,
  value?: MessageShape<Desc>
): ProtoFormShape<Desc>;
function protoToFormValues(
  desc: DescMessage,
  value?: MessageShape<DescMessage>
) {
  return messageToFormValues(desc, value ?? create(desc));
}

export { type ProtoMapFormEntry, protoToFormValues };
