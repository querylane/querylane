import { create, equals, fromJsonString, toJson } from "@bufbuild/protobuf";
import { expect, type Page, type Response } from "playwright/test";
import {
  buildInstanceMetricsInput,
  buildPreviousInstanceMetricsInput,
} from "../../src/lib/metrics";
import { QueryMetricsRequestSchema } from "../../src/protogen/querylane/console/v1alpha1/metrics_pb";
import {
  ExecuteQueryResponseSchema,
  SQLService,
} from "../../src/protogen/querylane/console/v1alpha1/sql_pb";
import {
  ADMIN_SHELL_FIXTURE,
  CONSOLE_FIXED_NOW,
} from "../../src/test/fixtures/console-resource-fixtures";
import { workbenchQueryResponses } from "../../src/test/fixtures/sql-workbench-fixtures";
import { mockDataExplorerApp } from "../tests/data-explorer-fixtures";
import { mockOverviewSupportData, mockRpc } from "../tests/helpers";
import {
  DATABASE_URL,
  INSTANCE_URL,
  mockConsoleResources,
} from "../visual/console-resource-fixtures";
import { connectStreamBody } from "../visual/serve-service";
import { settleMetricResponses } from "./settle-metric-response";

const ORDERS_BUTTON = /^orders 4 KB$/u;
const ORDERS_HEADING = /public\.orders/u;
const ORDERS_URL = /category=tables.*name=orders/u;
const RUN_BUTTON = /^Run/u;
const CONNECTIONS_TAB = /^Connections/u;
const EXPLORER = "/instances/production/databases/appdb/explorer?schema=public";
const WORKBENCH = `${DATABASE_URL}/workbench`;
const MEASURED_RANGE_HOURS = 6;
const MEASURED_DAY_HOURS = 24;
const MEASURED_WEEK_HOURS = 168;

interface ReactProfileJourney {
  act: (page: Page) => Promise<void>;
  id: string;
  prepare: (page: Page) => Promise<void>;
  setup: (page: Page) => Promise<void>;
}

async function prepareExplorer(page: Page) {
  await page.goto(EXPLORER);
  await expect(
    page.getByRole("heading", { name: "public", exact: true })
  ).toBeVisible();
}
async function prepareWorkbench(page: Page) {
  await page.goto(WORKBENCH);
  await expect(page.getByRole("textbox", { name: "SQL editor" })).toBeVisible();
}
function metricsWindowResponse(
  input:
    | ReturnType<typeof buildInstanceMetricsInput>
    | ReturnType<typeof buildPreviousInstanceMetricsInput>
) {
  const expected = create(QueryMetricsRequestSchema, input);
  return (response: Response) => {
    if (
      !(response.url().includes("MetricsService/QueryMetrics") && response.ok())
    ) {
      return false;
    }
    const payload = response.request().postData();
    if (payload === null) {
      throw new Error("Metrics request has no payload");
    }
    return equals(
      QueryMetricsRequestSchema,
      fromJsonString(QueryMetricsRequestSchema, payload),
      expected
    );
  };
}
async function prepareMetrics(page: Page) {
  await page.goto(INSTANCE_URL);
  await expect(
    page.getByRole("button", { name: "1h", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("img", { name: "74 of 100 connections in use" })
  ).toBeVisible();
  await page.getByRole("tab", { name: CONNECTIONS_TAB }).click();
  await expect(
    page.getByRole("img", { name: "Metric time series", exact: true })
  ).toBeVisible();
  await expect(page.getByText("previous", { exact: true })).toBeVisible();
}

const REACT_PROFILE_JOURNEYS: ReactProfileJourney[] = [
  {
    id: "explorer-selection-filter:v1",
    async setup(page) {
      await mockOverviewSupportData(page);
      await mockDataExplorerApp(page);
    },
    prepare: prepareExplorer,
    async act(page) {
      await page.getByPlaceholder("Filter…").fill("ord");
      await page.getByRole("button", { name: ORDERS_BUTTON }).click();
      await expect(
        page.getByRole("heading", { name: ORDERS_HEADING })
      ).toBeVisible();
      await expect(page.getByText("ada@example.com")).toBeVisible();
      await expect(page).toHaveURL(ORDERS_URL);
    },
  },
  {
    id: "sql-result-interaction:v1",
    async setup(page) {
      await mockConsoleResources(page, ADMIN_SHELL_FIXTURE);
      await mockRpc(page, "SQLService/ValidateQuery", {});
      await page.route(
        `**/${SQLService.typeName}/${SQLService.method.executeQuery.name}`,
        (route) =>
          route.fulfill({
            body: connectStreamBody(
              workbenchQueryResponses().map((message) =>
                toJson(ExecuteQueryResponseSchema, message)
              )
            ),
            contentType: "application/connect+json",
          })
      );
    },
    prepare: prepareWorkbench,
    async act(page) {
      await page
        .getByRole("textbox", { name: "SQL editor" })
        .fill("SELECT ref, carrier, eta FROM shipping.shipments;");
      await page.getByRole("button", { name: RUN_BUTTON }).click();
      const result = page.getByRole("gridcell", {
        name: "ML-2026-048292",
        exact: true,
      });
      await expect(result).toBeVisible();
      await result.click();
      await expect(result).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(result).not.toBeFocused();
    },
  },
  {
    id: "metrics-range-change:v1",
    async setup(page) {
      await mockConsoleResources(page, {
        ...ADMIN_SHELL_FIXTURE,
        metrics: true,
      });
    },
    prepare: prepareMetrics,
    async act(page) {
      const switchRange = async (label: "6h" | "24h" | "7d", hours: number) => {
        const range = page.getByRole("button", { name: label, exact: true });
        const response = page.waitForResponse(
          metricsWindowResponse(
            buildInstanceMetricsInput(
              "instances/production",
              CONSOLE_FIXED_NOW.getTime(),
              hours
            )
          )
        );
        const previousResponse = page.waitForResponse(
          metricsWindowResponse(
            buildPreviousInstanceMetricsInput(
              "instances/production",
              CONSOLE_FIXED_NOW.getTime(),
              hours
            )
          )
        );
        await range.click();
        await settleMetricResponses(
          await Promise.all([response, previousResponse]),
          async () => {
            await expect(range).toHaveAttribute("aria-pressed", "true");
            const chart = page.getByRole("img", {
              name: "Metric time series",
              exact: true,
            });
            await expect(
              page
                .locator('[data-querylane-slot="chart"]')
                .filter({ has: chart })
            ).toHaveAttribute("aria-busy", "false");
            await expect(chart).toBeVisible();
            await expect(
              page.getByText("previous", { exact: true })
            ).toBeVisible();
            // The UI SDK mounts an empty assertive live region at startup.
            // Keep announcements with content and all other alerts in scope.
            await expect(
              page
                .getByRole("alert")
                .and(
                  page.locator(
                    ':not([data-ui-sdk-announcer="assertive"]:empty)'
                  )
                )
            ).toHaveCount(0);
          }
        );
      };
      // Cycle three uncached ranges (6h -> 24h -> 7d) so Chromium's Profiler timer reliably clears timer resolution.
      await switchRange("6h", MEASURED_RANGE_HOURS);
      await switchRange("24h", MEASURED_DAY_HOURS);
      await switchRange("7d", MEASURED_WEEK_HOURS);
    },
  },
];

async function recordProfileJourney(
  page: Page,
  journey: ReactProfileJourney,
  expectedBuild: NonNullable<Window["querylaneReactProfileBuild"]>
) {
  async function prepare(phase: "warmup" | "measure") {
    // Each prepare navigates. Check the measured document and start the
    // recorder in one evaluation, without a navigation gap between them.
    await journey.prepare(page);
    await page.evaluate(
      ({ expected, id }) => {
        const identity = globalThis.window.querylaneReactProfileBuild;
        if (
          !identity ||
          identity.revision !== expected.revision ||
          identity.sourceDigest !== expected.sourceDigest ||
          identity.configDigest !== expected.configDigest
        ) {
          throw new Error(
            "Served profiling artifact identity does not match manifest"
          );
        }
        if (id === null) {
          return;
        }
        if (!globalThis.window.querylaneReactProfile) {
          throw new Error("Missing profiling-only runtime recorder");
        }
        globalThis.window.querylaneReactProfile.begin(id);
      },
      { expected: expectedBuild, id: phase === "measure" ? journey.id : null }
    );
  }

  await prepare("warmup");
  await journey.act(page);
  await prepare("measure");
  await journey.act(page);
  return await page.evaluate((id) => {
    if (!globalThis.window.querylaneReactProfile) {
      throw new Error("Missing profiling-only runtime recorder");
    }
    return globalThis.window.querylaneReactProfile.finish(id);
  }, journey.id);
}

export type { ReactProfileJourney };
export { REACT_PROFILE_JOURNEYS, recordProfileJourney };
