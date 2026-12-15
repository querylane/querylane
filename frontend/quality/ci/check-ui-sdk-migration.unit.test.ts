import { readFileSync } from "node:fs";
import nodePath from "node:path";
import { beforeAll, expect, test } from "@rstest/core";
import {
  BASE_UI_FOUNDATIONS,
  migrationViolations,
} from "./check-ui-sdk-migration";

const dependencies = {
  "@base-ui/react": "1.9.0",
  "@ui-sdk/core": "0.1.0-beta.13",
  "@ui-sdk/react": "0.1.0-beta.13",
};

const foundations = new Map<string, string>();

beforeAll(() => {
  for (const path of BASE_UI_FOUNDATIONS) {
    foundations.set(
      path,
      readFileSync(
        nodePath.resolve(import.meta.dirname, "../..", path),
        "utf-8"
      )
    );
  }
});

test("accepts the installed Base UI foundations and pinned SDK enhancements", () => {
  expect(migrationViolations({ dependencies }, foundations)).toEqual([]);
});

test("an untracked move cannot silently drop a foundation from the audit", () => {
  const files = new Map(foundations);

  files.delete("src/components/ui/buttons/button.tsx");

  expect(migrationViolations({ dependencies }, files)).toEqual([
    "Missing Base UI foundation: src/components/ui/buttons/button.tsx",
  ]);
});

test("rejects unpinned adapters, legacy dependencies, and feature imports", () => {
  expect(
    migrationViolations(
      {
        dependencies: {
          ...dependencies,
          "@ui-sdk/react": "^0.1.0-beta.13",
          cmdk: "1.1.1",
        },
      },
      new Map([
        ...foundations,
        ["src/feature.tsx", 'import { Command } from "cmdk";'],
      ])
    )
  ).toEqual([
    "@ui-sdk/react must be pinned to 0.1.0-beta.13",
    "Remove replaced dependency cmdk",
    "src/feature.tsx still references cmdk",
  ]);
});

test("rejects missing manifests and legacy mock or dynamic import paths", () => {
  expect(
    migrationViolations(
      null,
      new Map([
        ...foundations,
        ["src/feature.test.tsx", "rs.mock('sonner', () => ({}))"],
        ["src/feature.tsx", 'const panels = import("react-resizable-panels")'],
      ])
    )
  ).toHaveLength(5);
});

test("rejects removing Base UI or replacing a core primitive with SDK components", () => {
  expect(
    migrationViolations(
      { dependencies: { ...dependencies, "@base-ui/react": undefined } },
      foundations
    )
  ).toEqual(["@base-ui/react must be pinned to 1.9.0"]);

  expect(
    migrationViolations(
      { dependencies },
      new Map([
        ...foundations,
        [
          "src/components/ui/buttons/button.tsx",
          'import { Button } from "@ui-sdk/react/button";',
        ],
      ])
    )
  ).toEqual([
    "src/components/ui/buttons/button.tsx must keep Base UI as its foundation",
  ]);
});
