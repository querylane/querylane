import type { DescField, DescMessage } from "@bufbuild/protobuf";
import { isWrapperDesc } from "@bufbuild/protobuf/wkt";
import type { FormValues } from "@/lib/core/field-model";
import type { StandardSchemaV1 } from "@/lib/core/standard-schema";
import { isRecord, isUnknownArray } from "@/lib/value-guards";
import { usesSpecialFormRepresentation } from "../conversion/well-known/representation.js";
import type { ListField, MapField, MessageField } from "../descriptor-utils.js";

const PROTO_FORM_ROOT_ERROR_KEY = "__protoFormRoot__";

type SchemaIssue = StandardSchemaV1.Issue;

type IssuePath = NonNullable<SchemaIssue["path"]>;

interface IssuePathCursor {
  desc: DescMessage | undefined;
  index: number;
  normalized: (string | number)[];
  stop: boolean;
}

const issuePathKey = (
  segment: StandardSchemaV1.PathSegment | PropertyKey | undefined
) =>
  segment !== null && typeof segment === "object" && "key" in segment
    ? segment.key
    : segment;

const normalizeMapIssuePath = ({
  field,
  path,
  values,
  cursor,
}: {
  field: MapField;
  path: IssuePath;
  values: FormValues;
  cursor: IssuePathCursor;
}) => {
  const key = issuePathKey(path[cursor.index + 1]);
  const entries = values[field.localName];
  const mapEntries = isUnknownArray(entries) ? entries : [];

  const mapIndex =
    typeof key === "string"
      ? mapEntries.findIndex((entry) => {
          if (!isRecord(entry)) {
            return false;
          }

          const { key: entryKey } = entry;

          return entryKey === key;
        })
      : -1;

  if (
    mapIndex !== -1 &&
    path.length > cursor.index + 2 &&
    field.mapKind === "message"
  ) {
    cursor.normalized.push(mapIndex, "value");

    cursor.desc = field.message;
    cursor.index += 1;

    return;
  }

  if (
    !isUnknownArray(entries) &&
    (typeof key === "string" || typeof key === "number")
  ) {
    cursor.normalized.push(key);

    cursor.index += 1;
    cursor.desc = field.message;

    return;
  }

  cursor.stop = true;
};

const normalizeMessageIssuePath = ({
  field,
  path,
  values,
  cursor,
}: {
  field: MessageField | (ListField & { listKind: "message" });
  path: IssuePath;
  values: FormValues;
  cursor: IssuePathCursor;
}) => {
  if (
    isWrapperDesc(field.message) ||
    usesSpecialFormRepresentation(field.message.typeName)
  ) {
    cursor.stop = true;

    return;
  }

  if (field.fieldKind === "list") {
    const key = issuePathKey(path[cursor.index + 1]);
    const entries = values[field.localName];

    if (
      typeof key === "number" &&
      (!isUnknownArray(entries) || key >= entries.length)
    ) {
      cursor.stop = true;

      return;
    }
  }

  cursor.desc = field.message;
};

const advanceIssuePath = ({
  path,
  values,
  cursor,
}: {
  path: IssuePath;
  values: FormValues;
  cursor: IssuePathCursor;
}) => {
  const key = issuePathKey(path[cursor.index]);

  if (typeof key === "number") {
    cursor.normalized.push(key);

    return;
  }

  if (!cursor.desc || typeof key !== "string") {
    cursor.normalized.push(String(key));

    return;
  }

  const field = cursor.desc.field[key];

  const oneof = cursor.desc.oneofs.find(
    (candidate) => candidate.localName === key
  );

  cursor.normalized.push(oneof?.localName ?? field?.localName ?? key);

  if (oneof || !field) {
    cursor.desc = undefined;

    return;
  }

  advanceFieldIssuePath({ field, path, values, cursor });
};

const advanceFieldIssuePath = ({
  field,
  path,
  values,
  cursor,
}: {
  field: DescField;
  path: IssuePath;
  values: FormValues;
  cursor: IssuePathCursor;
}) => {
  if (field.fieldKind === "map") {
    normalizeMapIssuePath({ field, path, values, cursor });

    return;
  }

  if (
    field.fieldKind === "message" ||
    (field.fieldKind === "list" && field.listKind === "message")
  ) {
    normalizeMessageIssuePath({ field, path, values, cursor });

    return;
  }

  cursor.desc = undefined;
};

const normalizeIssuePath = (
  desc: DescMessage,
  issue: SchemaIssue,
  values: FormValues
) => {
  const cursor: IssuePathCursor = {
    desc,
    normalized: [],
    index: 0,
    stop: false,
  };

  const path = issue.path ?? [];

  for (; cursor.index < path.length && !cursor.stop; cursor.index += 1) {
    advanceIssuePath({ path, values, cursor });
  }

  return cursor.normalized;
};

interface NormalizedProtoIssue {
  message: string;
  path: (string | number)[];
}

export {
  type NormalizedProtoIssue,
  normalizeIssuePath,
  PROTO_FORM_ROOT_ERROR_KEY,
};
