import { afterAll, afterEach } from "@rstest/core";
import { cleanup } from "@testing-library/react";
import type { Window as HappyWindow } from "happy-dom";
import "./rstest.console.setup";
import { reportTestRuntimeError } from "./test.console-guard";

declare const window: Pick<HappyWindow, "happyDOM">;

if (typeof globalThis.reportError !== "function") {
  Reflect.set(globalThis, "reportError", reportTestRuntimeError);
}

afterEach(function resetSharedDomTestEnvironment() {
  cleanup();

  document.body.replaceChildren();
});

afterAll(() => window.happyDOM.waitUntilComplete());
