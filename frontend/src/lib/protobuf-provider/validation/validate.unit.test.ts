import { create } from "@bufbuild/protobuf";
import { FieldMaskSchema } from "@bufbuild/protobuf/wkt";
import { expect, test } from "@rstest/core";
import { InstanceSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import { createDescriptorAwareStandardSchema } from "../validation-schema";
import { validateFormValuesAgainstProtoSchema } from "./validate";

test("reports an out-of-range int32 at the selected nested form path", async () => {
  const result = await validateFormValuesAgainstProtoSchema({
    desc: InstanceSchema,
    schema: createDescriptorAwareStandardSchema(InstanceSchema),
    values: {
      config: { port: "2147483648" },
      labels: [
        { key: "environment", value: "development" },
        { key: "environment", value: "production" },
      ],
    },
    context: {
      validationMask: create(FieldMaskSchema, { paths: ["config.port"] }),
    },
  });

  expect(result).toEqual({
    issues: [
      { message: "Enter a signed 32-bit integer.", path: ["config", "port"] },
    ],
  });
});

test("preserves the protobuf validator's nested field path and filters unselected siblings", async () => {
  const result = await validateFormValuesAgainstProtoSchema({
    desc: InstanceSchema,
    schema: createDescriptorAwareStandardSchema(InstanceSchema),
    values: { config: { port: "65536" }, displayName: "" },
    context: {
      validationMask: create(FieldMaskSchema, { paths: ["config.port"] }),
    },
  });

  expect(result.issues?.map(({ path }) => path)).toEqual([["config", "port"]]);
});
