import type { DescMessage } from "@bufbuild/protobuf";
import { create, fromJson, toJson } from "@bufbuild/protobuf";
import type { ProtoConversionOptions } from "./options.js";
import { protoToFormValues } from "./read.js";
import { isJsonValue } from "./well-known/json.js";
import { formValuesToProtoInit } from "./write.js";

const protoFormValuesToPayload = (
  desc: DescMessage,
  values: Record<string, unknown>,
  options: ProtoConversionOptions = {}
) => {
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
};

const protoPayloadToFormValues = (desc: DescMessage, payload: unknown) => {
  let values: ReturnType<typeof protoToFormValues> | undefined;

  try {
    const json = payload ?? {};

    values = isJsonValue(json)
      ? protoToFormValues(desc, fromJson(desc, json))
      : undefined;
  } catch {
    values = undefined;
  }

  return values;
};

export { protoFormValuesToPayload, protoPayloadToFormValues };
