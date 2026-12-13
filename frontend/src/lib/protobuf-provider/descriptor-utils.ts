import type { DescField } from "@bufbuild/protobuf";
import { FeatureSet_FieldPresence } from "@bufbuild/protobuf/wkt";

type ScalarField = Extract<DescField, { fieldKind: "scalar" }>;

type EnumField = Extract<DescField, { fieldKind: "enum" }>;

type MessageField = Extract<DescField, { fieldKind: "message" }>;

type ListField = Extract<DescField, { fieldKind: "list" }>;

type MapField = Extract<DescField, { fieldKind: "map" }>;

function tracksPresence(field: DescField) {
  return field.presence !== FeatureSet_FieldPresence.IMPLICIT;
}

export {
  type EnumField,
  type ListField,
  type MapField,
  type MessageField,
  type ScalarField,
  tracksPresence,
};
