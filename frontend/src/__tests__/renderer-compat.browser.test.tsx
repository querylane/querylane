import { page } from "@rstest/browser";
import { render } from "@rstest/browser-react";
import { expect, test } from "@rstest/core";
import { createElement, Fragment, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function EmbeddedCounter() {
  const [count, setCount] = useState(0);
  return (
    <svg height="100" width="320">
      <title>Embedded controls</title>
      <foreignObject height="100" width="320">
        <Button
          onClick={() => {
            setCount((value) => value + 1);
          }}
        >
          Increase count {count}
        </Button>
      </foreignObject>
    </svg>
  );
}

test("preserves native HTML button behavior inside SVG foreignObject", async () => {
  await render(<EmbeddedCounter />);
  expect(document.querySelector("button")?.namespaceURI).toBe(
    "http://www.w3.org/1999/xhtml"
  );
  await page.getByRole("button", { name: "Increase count 0" }).click();
  await expect
    .element(page.getByRole("button", { name: "Increase count 1" }))
    .toBeVisible();
});

test("normalizes focus events while preserving their native events", async () => {
  const events: string[][] = [];
  await render(
    <>
      <Input
        aria-label="First field"
        onBlur={(event) => {
          events.push([event.type, event.nativeEvent.type]);
        }}
        onFocus={(event) => {
          events.push([event.type, event.nativeEvent.type]);
        }}
      />
      <Input aria-label="Second field" />
    </>
  );
  await page.getByRole("textbox", { name: "First field" }).focus();
  await page.getByRole("textbox", { name: "Second field" }).focus();
  expect(events).toEqual([
    ["focus", "focusin"],
    ["blur", "focusout"],
  ]);
});

function FragmentToggle({
  depth = 1,
  fragmentKey,
}: {
  depth?: number;
  fragmentKey?: string | undefined;
}) {
  const [wrapped, setWrapped] = useState(false);
  const button = (
    <Button
      aria-pressed={wrapped}
      onClick={() => {
        setWrapped((value) => !value);
      }}
    >
      Toggle wrapper
    </Button>
  );
  if (!wrapped) {
    return button;
  }
  const fragment = createElement(
    Fragment,
    fragmentKey === undefined ? null : { key: fragmentKey },
    button
  );
  return depth === 1 ? fragment : createElement(Fragment, null, fragment);
}

test.each([
  { depth: 1, fragmentKey: undefined, retained: true },
  { depth: 2, fragmentKey: undefined, retained: false },
  { depth: 1, fragmentKey: "keyed", retained: false },
])(
  "preserves the React control identity contract at depth $depth with key $fragmentKey",
  async ({ depth, fragmentKey, retained }) => {
    await render(<FragmentToggle depth={depth} fragmentKey={fragmentKey} />);
    const originalButton = document.querySelector("button");
    await page.getByRole("button", { name: "Toggle wrapper" }).click();
    await expect
      .element(page.getByRole("button", { name: "Toggle wrapper" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector("button") === originalButton).toBe(retained);
  }
);

test("preserves SVG gradient colors, opacity, and stroke scaling", async () => {
  await render(
    <svg height="100" width="100">
      <title>Gradient preview</title>
      <defs>
        <linearGradient id="renderer-compat-gradient">
          <stop offset="0" stopColor="currentColor" stopOpacity={0.25} />
        </linearGradient>
      </defs>
      <rect
        fill="url(#renderer-compat-gradient)"
        height="100"
        vectorEffect="non-scaling-stroke"
        width="100"
      />
    </svg>
  );
  expect(document.querySelector("rect")?.getAttribute("vector-effect")).toBe(
    "non-scaling-stroke"
  );
  const stops = document.querySelectorAll("stop");
  expect(stops).toHaveLength(1);
  for (const stop of stops) {
    expect(stop.getAttribute("stop-color")).toBe("currentColor");
    expect(stop.getAttribute("stop-opacity")).toBe("0.25");
    expect(getComputedStyle(stop).stopOpacity).toBe("0.25");
  }
});

function NestedPortalPropagation({
  events,
  innerHost,
  outerHost,
}: {
  events: string[];
  innerHost: HTMLElement;
  outerHost: HTMLElement;
}) {
  return (
    <div
      onPointerDown={() => {
        events.push("root-bubble");
      }}
      onPointerDownCapture={() => {
        events.push("root-capture");
      }}
    >
      {createPortal(
        <div
          onPointerDown={() => {
            events.push("outer-bubble");
          }}
          onPointerDownCapture={() => {
            events.push("outer-capture");
          }}
        >
          {createPortal(
            <Button
              onPointerDown={() => {
                events.push("button-bubble");
              }}
            >
              Portaled trigger
            </Button>,
            innerHost
          )}
        </div>,
        outerHost
      )}
    </div>
  );
}

test("propagates capture and bubble events across nested portals in React tree order", async () => {
  const events: string[] = [];
  const outerHost = document.createElement("div");
  const innerHost = document.createElement("div");
  outerHost.append(innerHost);
  document.body.append(outerHost);
  const view = await render(
    <NestedPortalPropagation
      events={events}
      innerHost={innerHost}
      outerHost={outerHost}
    />
  );
  try {
    await page.getByRole("button", { name: "Portaled trigger" }).click();
    expect(events).toEqual([
      "root-capture",
      "outer-capture",
      "button-bubble",
      "outer-bubble",
      "root-bubble",
    ]);
  } finally {
    await view.unmount();
    outerHost.remove();
  }
});
