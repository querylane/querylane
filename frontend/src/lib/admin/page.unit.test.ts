import { expect, test } from "@rstest/core";
import { resolveCurrentAdminPage } from "./page";

test("resource names that match navigation labels do not select a different page", () => {
  expect(
    resolveCurrentAdminPage({
      pathname: "/instances/roles/databases/activity",
      scope: "database",
      value: undefined,
    })
  ).toBe("database.overview");

  expect(
    resolveCurrentAdminPage({
      pathname: "/instances/primary/roles/configuration",
      scope: "instance",
      value: undefined,
    })
  ).toBe("instance.roles");
});
