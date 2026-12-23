import { create } from "@bufbuild/protobuf";
import { describe, expect, test } from "@rstest/core";
import { isConcurrentRefreshReady } from "@/features/data-explorer/views/materialized/model";
import type { TableIndex } from "@/protogen/querylane/console/v1alpha1/table_pb";
import { TableIndexSchema } from "@/protogen/querylane/console/v1alpha1/table_pb";

const index = (
  values: Partial<
    Pick<TableIndex, "hasExpression" | "isUnique" | "isValid" | "predicate">
  >
) => create(TableIndexSchema, values);

describe("isConcurrentRefreshReady", () => {
  test("requires a populated view and a valid plain unique index", () => {
    const qualifyingIndex = index({ isUnique: true, isValid: true });

    expect(isConcurrentRefreshReady(true, [qualifyingIndex])).toBe(true);
    expect(isConcurrentRefreshReady(false, [qualifyingIndex])).toBe(false);

    expect(
      isConcurrentRefreshReady(true, [
        index({ isUnique: true, isValid: false }),
        index({ isUnique: true, isValid: true, hasExpression: true }),
        index({ isUnique: true, isValid: true, predicate: "active" }),
      ])
    ).toBe(false);
  });
});
