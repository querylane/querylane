import type { RstestConfig } from "@rstest/core";
import unit from "./rstest.unit.config";
import integration from "./rstest.integration.config";

const useIntegration = process.env.BENCH_SUITE === "integration";
const config = useIntegration ? integration : unit;
const mode = process.env.BENCH_DOM;
const stock = mode === "ctrl-stock";
const ctrl = stock || mode === "ctrl-rtl";
export default {
  ...config,
  include: useIntegration
    ? config.include
    : ["src/**/*.unit.{test,spec}.{ts,tsx}"],
  exclude: ["src/__tests__/turbo-dom-environment.unit.test.ts"],
  ...(ctrl
    ? {
        setupFiles: ["./rstest.ctrl.bench-setup.ts", "./rstest.setup.ts"],
        resolve: {
          ...config.resolve,
          alias: {
            ...config.resolve.alias,
            ...(stock
              ? {}
              : {
                  "@testing-library/react": "@ctrl/dom/react",
                  "@testing-library/dom": "@ctrl/dom/testing-library",
                  "@testing-library/user-event": "@ctrl/dom/user-event",
                }),
          },
        },
      }
    : mode === "happy-dom" || mode === "jsdom"
      ? {
          testEnvironment: {
            name: mode,
            prebundle: "auto",
            options: { url: "http://localhost:3000" },
          },
          setupFiles: ["./rstest.legacy-dom.bench-setup.ts", "./rstest.setup.ts"],
        }
      : {}),
} satisfies RstestConfig;
