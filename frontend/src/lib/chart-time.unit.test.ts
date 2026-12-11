import { expect, test } from "@rstest/core";
import { buildTimeTicks } from "./chart-time";

test("aligns an off-grid domain to local wall-clock hours", () => {
  const start = new Date(2026, 6, 5, 9, 17);
  const end = new Date(2026, 6, 5, 12, 7);

  expect(buildTimeTicks(start.getTime(), end.getTime(), 4)).toEqual([
    new Date(2026, 6, 5, 10),
    new Date(2026, 6, 5, 11),
    new Date(2026, 6, 5, 12),
  ]);
});
