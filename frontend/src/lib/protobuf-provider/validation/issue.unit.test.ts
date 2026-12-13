import { StructSchema } from "@bufbuild/protobuf/wkt";
import { expect, test } from "@rstest/core";
import { normalizeIssuePath } from "./issue";

test("maps nested validation errors to original map row indexes after empty rows", () => {
  const path = normalizeIssuePath(
    StructSchema,
    {
      message: "Invalid nested value",
      path: ["fields", "kept", "kind", "value"],
    },
    {
      fields: [
        null,
        { key: "kept", value: { kind: { case: "numberValue", value: 3 } } },
      ],
    }
  );

  expect(path).toEqual(["fields", 1, "value", "kind", "value"]);
});
