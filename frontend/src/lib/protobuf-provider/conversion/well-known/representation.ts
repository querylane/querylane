import { DURATION_TYPE } from "./duration.js";
import { LIST_VALUE_TYPE, STRUCT_TYPE, VALUE_TYPE } from "./json.js";
import { ANY_TYPE, FIELD_MASK_TYPE } from "./opaque.js";
import { TIMESTAMP_TYPE } from "./timestamp.js";

const PROTO_JSON_FALLBACK_TYPES = new Set<string>([
  TIMESTAMP_TYPE,
  DURATION_TYPE,
  FIELD_MASK_TYPE,
  STRUCT_TYPE,
  VALUE_TYPE,
  LIST_VALUE_TYPE,
  ANY_TYPE,
]);

function usesSpecialFormRepresentation(typeName: string) {
  return PROTO_JSON_FALLBACK_TYPES.has(typeName);
}

export { usesSpecialFormRepresentation };
