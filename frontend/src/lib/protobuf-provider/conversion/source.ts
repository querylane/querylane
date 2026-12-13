import {
  clone,
  type DescField,
  type DescMessage,
  type DescOneof,
  isMessage,
  type MessageShape,
  toJsonString,
} from "@bufbuild/protobuf";
import type { FormValues } from "@/lib/core/field-model";
import { isRecord, isUnknownArray } from "@/lib/value-guards";
import { preserveTimestampSourcePrecision } from "./well-known/timestamp.js";

function knownMessageValuesEqual({
  desc,
  left,
  right,
  preserveTimestampPrecision,
}: {
  desc: DescMessage;
  left: FormValues;
  right: FormValues;
  preserveTimestampPrecision: boolean;
}) {
  if (!(isMessage(left, desc) && isMessage(right, desc))) {
    return false;
  }

  if (toJsonString(desc, left) === toJsonString(desc, right)) {
    return true;
  }

  if (!(preserveTimestampPrecision && isMessage(left, desc))) {
    return false;
  }

  const comparable = clone(desc, left);

  preserveMessageUnknownFields({
    desc,
    target: comparable,
    source: right,
    preserveTimestampPrecision: true,
  });

  return toJsonString(desc, comparable) === toJsonString(desc, right);
}

interface RepeatedMatchContext {
  desc: DescMessage;
  matchedSourceIndexes: ReadonlySet<number>;
  matchedTargetIndexes: ReadonlySet<number>;
  preserveTimestampPrecision: boolean;
  source: unknown[];
  target: unknown[];
  targetValue: FormValues;
}

function uniqueRepeatedSourceIndex({
  desc,
  targetValue,
  source,
  target,
  matchedSourceIndexes,
  matchedTargetIndexes,
  preserveTimestampPrecision,
}: RepeatedMatchContext) {
  const candidates = source.flatMap((value, candidateIndex) =>
    !matchedSourceIndexes.has(candidateIndex) &&
    isRecord(value) &&
    knownMessageValuesEqual({
      desc,
      left: targetValue,
      right: value,
      preserveTimestampPrecision,
    })
      ? [candidateIndex]
      : []
  );

  if (candidates.length !== 1) {
    return undefined;
  }

  const [index] = candidates;
  const sourceValue = index === undefined ? undefined : source[index];

  if (!isRecord(sourceValue)) {
    return undefined;
  }

  const competitors = target.filter(
    (candidate, targetIndex) =>
      !matchedTargetIndexes.has(targetIndex) &&
      isRecord(candidate) &&
      knownMessageValuesEqual({
        desc,
        left: candidate,
        right: sourceValue,
        preserveTimestampPrecision,
      })
  );

  return competitors.length === 1 ? index : undefined;
}

function preserveRepeatedMessageUnknownFields({
  desc,
  target,
  source,
  preserveTimestampPrecision,
}: {
  desc: DescMessage;
  target: unknown[];
  source: unknown[];
  preserveTimestampPrecision: boolean;
}) {
  const matchedSourceIndexes = new Set<number>();
  const matchedTargetIndexes = new Set<number>();

  for (const [targetIndex, targetValue] of target.entries()) {
    if (!isRecord(targetValue)) {
      continue;
    }

    const sourceIndex = uniqueRepeatedSourceIndex({
      desc,
      targetValue,
      source,
      target,
      matchedSourceIndexes,
      matchedTargetIndexes,
      preserveTimestampPrecision,
    });

    if (sourceIndex === undefined) {
      continue;
    }

    const sourceValue = source[sourceIndex];

    if (!isRecord(sourceValue)) {
      continue;
    }

    preserveMessageUnknownFields({
      desc,
      target: targetValue,
      source: sourceValue,
      preserveTimestampPrecision,
    });

    matchedSourceIndexes.add(sourceIndex);

    matchedTargetIndexes.add(targetIndex);
  }

  preservePositionalUnknownFields({
    desc,
    target,
    source,
    matchedSourceIndexes,
    matchedTargetIndexes,
    preserveTimestampPrecision,
  });
}

function preservePositionalUnknownFields({
  desc,
  target,
  source,
  matchedSourceIndexes,
  matchedTargetIndexes,
  preserveTimestampPrecision,
}: Omit<RepeatedMatchContext, "targetValue">) {
  if (target.length !== source.length) {
    return;
  }

  for (const [index, targetValue] of target.entries()) {
    const sourceValue = source[index];

    if (
      matchedTargetIndexes.has(index) ||
      matchedSourceIndexes.has(index) ||
      !isRecord(targetValue) ||
      !isRecord(sourceValue)
    ) {
      continue;
    }

    preserveMessageUnknownFields({
      desc,
      target: targetValue,
      source: sourceValue,
      preserveTimestampPrecision,
    });
  }
}

function preserveMapUnknownFields({
  desc,
  target,
  source,
  preserveTimestampPrecision,
}: {
  desc: DescMessage;
  target: FormValues;
  source: FormValues;
  preserveTimestampPrecision: boolean;
}) {
  for (const [key, targetValue] of Object.entries(target)) {
    const sourceValue = source[key];

    if (isRecord(targetValue) && isRecord(sourceValue)) {
      preserveMessageUnknownFields({
        desc,
        target: targetValue,
        source: sourceValue,
        preserveTimestampPrecision,
      });
    }
  }
}

function preserveFieldUnknownFields({
  field,
  target,
  source,
  preserveTimestampPrecision,
}: {
  field: DescField;
  target: unknown;
  source: unknown;
  preserveTimestampPrecision: boolean;
}) {
  switch (field.fieldKind) {
    case "message":
      if (isRecord(target) && isRecord(source)) {
        preserveMessageUnknownFields({
          desc: field.message,
          target,
          source,
          preserveTimestampPrecision,
        });
      }

      return;
    case "list":
      if (
        field.listKind === "message" &&
        isUnknownArray(target) &&
        isUnknownArray(source)
      ) {
        preserveRepeatedMessageUnknownFields({
          desc: field.message,
          target,
          source,
          preserveTimestampPrecision,
        });
      }

      return;
    case "map":
      if (field.mapKind === "message" && isRecord(target) && isRecord(source)) {
        preserveMapUnknownFields({
          desc: field.message,
          target,
          source,
          preserveTimestampPrecision,
        });
      }

      break;
    case "enum":
    case "scalar":
      break;
    default:
      throw new TypeError(
        `Unsupported field: ${String(field satisfies never)}`
      );
  }
}

function preserveOneofUnknownFields({
  member,
  target,
  source,
  preserveTimestampPrecision,
}: {
  member: DescOneof;
  target: unknown;
  source: unknown;
  preserveTimestampPrecision: boolean;
}) {
  if (!(isRecord(target) && isRecord(source))) {
    return;
  }

  const targetCase = target["case"];

  if (typeof targetCase !== "string" || targetCase !== source["case"]) {
    return;
  }

  const field = member.fields.find(
    (candidate) => candidate.localName === targetCase
  );

  if (field) {
    preserveFieldUnknownFields({
      field,
      target: target["value"],
      source: source["value"],
      preserveTimestampPrecision,
    });
  }
}

function preserveMessageUnknownFields({
  desc,
  target,
  source,
  preserveTimestampPrecision = false,
}: {
  desc: DescMessage;
  target: FormValues;
  source: FormValues;
  preserveTimestampPrecision?: boolean;
}) {
  if (preserveTimestampPrecision) {
    preserveTimestampSourcePrecision(target, source);
  }

  const hasUnknownFields = Boolean(source["$unknown"]);

  if (hasUnknownFields) {
    target["$unknown"] = structuredClone(source["$unknown"]);
  }

  for (const member of desc.members) {
    if (member.kind === "oneof") {
      preserveOneofUnknownFields({
        member,
        target: target[member.localName],
        source: source[member.localName],
        preserveTimestampPrecision,
      });

      continue;
    }

    preserveFieldUnknownFields({
      field: member,
      target: target[member.localName],
      source: source[member.localName],
      preserveTimestampPrecision,
    });
  }
}

function preserveProtoMessageSource<Desc extends DescMessage>(
  desc: Desc,
  target: MessageShape<Desc>,
  source?: MessageShape<Desc>
) {
  if (!source) {
    return target;
  }

  const message = clone(desc, target);

  preserveMessageUnknownFields({ desc, target: message, source });

  return message;
}

export { preserveMessageUnknownFields, preserveProtoMessageSource };
