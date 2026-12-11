import { expect, rs, test } from "@rstest/core";
import { within } from "@testing-library/dom";
import happyDom from "happy-dom/package.json" with { type: "json" };
import { consumeObservedConsoleError } from "../../test.console-guard";

test("accessible names terminate when a checkbox references its containing label", () => {
  const label = document.createElement("label");
  label.id = "field";
  const checkbox = document.createElement("span");
  checkbox.setAttribute("role", "checkbox");
  checkbox.setAttribute("aria-labelledby", label.id);
  label.append(checkbox, document.createTextNode("measurement"));
  document.body.append(label);
  expect(within(label).getByRole("checkbox", { name: "measurement" })).toBe(
    checkbox
  );
});

test("the installed Happy DOM window and defaultView share the test globals", () => {
  expect(globalThis.navigator.userAgent).toContain(
    `HappyDOM/${happyDom.version}`
  );
  expect(globalThis.window).toBe(globalThis);
  expect(document.defaultView).toBe(globalThis.window);
  const customEvent = new CustomEvent("querylane", { detail: "draft" });
  expect(customEvent).toBeInstanceOf(Event);
});

test("tree walker traversal uses the published NodeFilter constants", () => {
  const container = document.createElement("div");
  const button = document.createElement("button");
  button.textContent = "Inspect";
  container.append(button);
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT);
  expect(walker.nextNode()).toBe(button);
  expect(NodeFilter.FILTER_ACCEPT).toBe(1);
});

test("animation frames use the runner's fake timers", () => {
  rs.useFakeTimers();
  try {
    const frames: number[] = [];
    requestAnimationFrame((time) => {
      frames.push(time);
    });
    expect(frames).toHaveLength(0);
    rs.advanceTimersByTime(16);
    expect(frames).toHaveLength(1);
  } finally {
    rs.useRealTimers();
  }
});

test("reported runtime errors reach the unexpected console guard", () => {
  const error = new Error("test runtime failure");
  reportError(error);
  expect(consumeObservedConsoleError((observed) => observed === error)).toBe(
    true
  );
});
