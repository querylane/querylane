import { afterEach } from "@rstest/core";
import { cleanup } from "@testing-library/react";
import "./rstest.console.setup";
import { reportTestRuntimeError } from "./test.console-guard";

if (typeof globalThis.reportError !== "function") {
  Reflect.set(globalThis, "reportError", reportTestRuntimeError);
}

afterEach(function resetSharedDomTestEnvironment() {
  cleanup();

  document.body.replaceChildren();
});
