import type { DescMessage } from "@bufbuild/protobuf";

interface FormErrorMessage {
  criterion?: string;
  message: string;
}

const mapEntryCriteriaPrefix = (key: readonly (string | number)[]) =>
  `map:${JSON.stringify(key)}:`;

const formErrorTarget = (
  schema: DescMessage,
  path: readonly (string | number)[]
) => {
  const [head, ...key] = path;

  const isMapEntry =
    key.length > 0 &&
    schema.fields.some(
      (field) => field.localName === head && field.fieldKind === "map"
    );

  return isMapEntry
    ? { criterion: mapEntryCriteriaPrefix(key), path: String(head) }
    : { criterion: "", path: path.join(".") };
};

export type { FormErrorMessage };

export { formErrorTarget, mapEntryCriteriaPrefix };
