import { reportTestRuntimeError } from "./test.console-guard";
if (typeof globalThis.reportError !== "function") {
  Reflect.set(globalThis, "reportError", reportTestRuntimeError);
}
