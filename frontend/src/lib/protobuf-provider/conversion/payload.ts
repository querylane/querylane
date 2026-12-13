import { create, type DescMessage, fromJson, toJson } from "@bufbuild/protobuf";
import type { ProtoConversionOptions } from "./options.js";
import { protoToFormValues } from "./read.js";
import { isJsonValue } from "./well-known/json.js";
import { formValuesToProtoInit } from "./write.js";

function protoFormValuesToPayload(
  desc: DescMessage,
  values: Record<string, unknown>,
  options: ProtoConversionOptions = {}
) {
  try {
    const init = formValuesToProtoInit(desc, values, options);
    const message = create(desc, init);

    return toJson(desc, message, { alwaysEmitImplicit: true });
  } catch {
    try {
      return formValuesToProtoInit(desc, values, options);
    } catch {
      return values;
    }
  }
}

function protoPayloadToFormValues(desc: DescMessage, payload: unknown) {
  try {
    const json = payload ?? {};

    if (!isJsonValue(json)) {
      throw new TypeError("Expected a JSON protobuf payload");
    }

    const message = fromJson(desc, json);

    return protoToFormValues(desc, message);
  } catch {
    return undefined;
  }
}

export { protoFormValuesToPayload, protoPayloadToFormValues };
