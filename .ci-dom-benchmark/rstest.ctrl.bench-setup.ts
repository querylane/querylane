import { register } from "@ctrl/dom/register/pure";
import { afterAll } from "@rstest/core";
import { reportTestRuntimeError } from "./test.console-guard";

const registration = register({ url: "http://localhost:3000", compat: "modern", timeSkip: true });
if (typeof globalThis.reportError !== "function") {
  Reflect.set(globalThis, "reportError", reportTestRuntimeError);
}
afterAll(() => registration.unregister());
