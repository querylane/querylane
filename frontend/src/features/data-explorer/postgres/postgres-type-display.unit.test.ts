import { create } from "@bufbuild/protobuf";
import { expect, test } from "@rstest/core";
import { describePostgresType } from "@/features/data-explorer/postgres/postgres-type-display";
import {
  ColumnSchema,
  DataType,
} from "@/protogen/querylane/console/v1alpha1/table_pb";

function column(
  rawType: string,
  dataType: DataType,
  characterMaximumLength = 0
) {
  return create(ColumnSchema, {
    characterMaximumLength,
    columnName: "value",
    dataType,
    rawType,
  });
}

test("describes PostgreSQL 19 unsigned integers and database aliases", () => {
  const unsigned = describePostgresType(column("oid8", DataType.INTEGER));

  expect(unsigned.badges).toContain("64-bit");
  expect(unsigned.summary).toBe("Unsigned 64-bit whole number.");

  expect(
    describePostgresType(column("regdatabase", DataType.UNKNOWN)).category
  ).toBe("Object ID");
});
