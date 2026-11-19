import { expect, test } from "@rstest/core";
import { parseRefreshIntervalInput } from "./refresh-settings";

test("parses English weekday names and times", async () => {
  const sundayNoonLocal = new Date(2026, 5, 14, 12);

  expect(
    await parseRefreshIntervalInput("Monday at 9am", sundayNoonLocal)
  ).toEqual({
    intervalMs: 75_600_000,
    ok: true,
  });
});
