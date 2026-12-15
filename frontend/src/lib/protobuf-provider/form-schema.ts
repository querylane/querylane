import type { DescMessage, MessageShape } from "@bufbuild/protobuf";
import type { FormValues } from "@/lib/core/field-model";
import type { StandardSchemaV1 } from "@/lib/core/standard-schema";

import type { ProtoFormOptions } from "./conversion/options.js";
import { validateFormValuesAgainstProtoSchema } from "./validation/validate.js";
import { createDescriptorAwareStandardSchema } from "./validation-schema.js";

const isFormValueObject = (value: unknown): value is FormValues =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const createProtoFormSchema = <
  Input extends object = FormValues,
  Desc extends DescMessage = DescMessage,
>(
  desc: Desc,
  options: ProtoFormOptions = {}
) => {
  const messageSchema = createDescriptorAwareStandardSchema(desc, options);

  const schema: StandardSchemaV1<Input, MessageShape<Desc>> = {
    "~standard": {
      validate: async (value) => {
        if (!isFormValueObject(value)) {
          return {
            issues: [
              { message: "Expected form values to be an object.", path: [] },
            ],
          };
        }

        return await validateFormValuesAgainstProtoSchema({
          desc,
          values: value,
          schema: messageSchema,
          options,
        });
      },
      vendor: "protoform",
      version: 1,
    },
  };

  return schema;
};
