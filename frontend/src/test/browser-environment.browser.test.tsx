import { page } from "@rstest/browser";
import { expect, test } from "@rstest/core";
import { render } from "@/test/render-ui.test-utils";

const expectedTheme =
  import.meta.env.PUBLIC_TEST_BROWSER_THEME === "dark" ? "dark" : "light";

test("browser test setup applies the configured theme and reduced motion", () => {
  const root = document.documentElement;
  const { visualTheme, testMotion } = root.dataset;
  const otherTheme = expectedTheme === "dark" ? "light" : "dark";

  expect(root.classList.contains(expectedTheme)).toBe(true);
  expect(root.classList.contains(otherTheme)).toBe(false);
  expect(visualTheme).toBe(expectedTheme);
  expect(testMotion).toBe("reduced");
  expect(root.style.colorScheme).toBe(expectedTheme);

  expect(
    globalThis.window.matchMedia(`(prefers-color-scheme: ${expectedTheme})`)
      .matches
  ).toBe(true);

  expect(
    globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
  ).toBe(true);
});

test("browser test environment loads app styles and deterministic visual-test CSS", async () => {
  await render(
    <div data-visual-test-root="">
      <div className="rounded-xl bg-primary p-4 text-primary-foreground">
        Styled browser frame
      </div>
    </div>
  );

  const styledElement = page.getByText("Styled browser frame");

  await expect.element(styledElement).toBeVisible();

  await expect.element(styledElement).toHaveCSS("padding-top", "16px");

  await expect
    .element(styledElement)
    .not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await expect.element(styledElement).not.toHaveCSS("border-radius", "0px");

  await expect.element(styledElement).toHaveCSS("animation-duration", "0.001s");

  await expect
    .element(styledElement)
    .toHaveCSS("caret-color", "rgba(0, 0, 0, 0)");
});

test("programmatic clicks have the browser's synthetic pointer-event shape", () => {
  const control = document.createElement("button");
  let received: Event | undefined;

  control.addEventListener("click", (event) => {
    received = event;
  });

  control.click();

  expect(received).toBeInstanceOf(PointerEvent);

  expect(received).toMatchObject({
    bubbles: true,
    cancelable: true,
    composed: true,
    detail: 0,
    pointerId: -1,
    pointerType: "",
    view: globalThis.window,
  });
});

test("attribute handles stay live without being reused after removal or cloning", () => {
  const element = document.createElement("span");

  expect(element.getAttributeNode("missing")).toBeNull();

  element.setAttribute("aria-label", "before");

  const attribute = element.getAttributeNode("aria-label");

  expect(attribute).not.toBeNull();

  element.setAttribute("aria-label", "after");

  expect(element.getAttributeNode("aria-label")).toBe(attribute);
  expect(attribute?.value).toBe("after");

  if (attribute) {
    attribute.value = "edited";
  }

  expect(element.getAttribute("aria-label")).toBe("edited");

  const clone = document.importNode(element);

  expect(clone.getAttributeNode("aria-label")?.value).toBe("edited");
  expect(clone.getAttributeNode("aria-label")).not.toBe(attribute);

  element.removeAttribute("aria-label");

  expect(attribute?.ownerElement).toBeNull();

  if (attribute) {
    attribute.value = "detached";
  }

  expect(attribute?.value).toBe("detached");
  expect(element.getAttribute("aria-label")).toBeNull();

  element.setAttribute("aria-label", "replacement");

  expect(element.getAttributeNode("aria-label")).not.toBe(attribute);
  expect(element.getAttribute("aria-label")).toBe("replacement");
});

test("browser fetch can read a blob object URL", async () => {
  const blob = new Blob(["querylane"], { type: "text/plain" });
  const url = URL.createObjectURL(blob);

  try {
    const response = await fetch(url);

    expect(await response.text()).toBe("querylane");
  } finally {
    URL.revokeObjectURL(url);
  }
});
