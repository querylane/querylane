import { page } from "@rstest/browser";
import { render } from "@rstest/browser-react";
import { expect, test } from "@rstest/core";
import {
  type ChangeEvent,
  createElement,
  Fragment,
  useId,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

function EmbeddedCounter() {
  const [count, setCount] = useState(0);
  return (
    <svg height="100" viewBox="0 0 320 100" width="320">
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

test("normalizes focus events while preserving native metadata and prototype fields", async () => {
  const events: {
    bubbles: boolean;
    cancelable: boolean;
    currentTargetMatchesInput: boolean;
    nativeType: string;
    timeStampIsFinite: boolean;
    type: string;
  }[] = [];
  await render(
    <>
      <Input
        aria-label="First field"
        onBlur={(event) => {
          events.push({
            bubbles: event.bubbles,
            cancelable: event.cancelable,
            currentTargetMatchesInput:
              event.currentTarget === event.target &&
              event.currentTarget instanceof HTMLInputElement,
            nativeType: event.nativeEvent.type,
            timeStampIsFinite: Number.isFinite(event.timeStamp),
            type: event.type,
          });
        }}
        onFocus={(event) => {
          events.push({
            bubbles: event.bubbles,
            cancelable: event.cancelable,
            currentTargetMatchesInput:
              event.currentTarget === event.target &&
              event.currentTarget instanceof HTMLInputElement,
            nativeType: event.nativeEvent.type,
            timeStampIsFinite: Number.isFinite(event.timeStamp),
            type: event.type,
          });
        }}
      />
      <Input aria-label="Second field" />
    </>
  );
  await page.getByRole("textbox", { name: "First field" }).focus();
  await page.getByRole("textbox", { name: "Second field" }).focus();
  expect(events).toEqual([
    {
      bubbles: true,
      cancelable: false,
      currentTargetMatchesInput: true,
      nativeType: "focusin",
      timeStampIsFinite: true,
      type: "focus",
    },
    {
      bubbles: true,
      cancelable: false,
      currentTargetMatchesInput: true,
      nativeType: "focusout",
      timeStampIsFinite: true,
      type: "blur",
    },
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

function svgElement(tag: string, props: Record<string, unknown>) {
  return createElement(tag, props);
}

test("preserves SVG kebab-case presentation attributes and camelCase geometry attributes", async () => {
  await render(
    <svg
      height="100"
      preserveAspectRatio="xMidYMid meet"
      viewBox="0 0 100 100"
      width="100"
    >
      <title>Gradient preview</title>
      <defs>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id="renderer-compat-gradient"
        >
          <stop offset="0" stopColor="currentColor" stopOpacity={0.25} />
        </linearGradient>
        <clipPath clipPathUnits="objectBoundingBox" id="renderer-compat-clip">
          <rect height="1" width="1" />
        </clipPath>
        <marker
          id="renderer-compat-arrow"
          markerHeight="6"
          markerWidth="6"
          refX="3"
          refY="3"
        >
          <path d="M0,0 L6,3 L0,6 Z" />
        </marker>
      </defs>
      {svgElement("rect", {
        fill: "url(#renderer-compat-gradient)",
        height: "100",
        markerEnd: "url(#renderer-compat-arrow)",
        paintOrder: "stroke",
        shapeRendering: "crispEdges",
        transformOrigin: "50% 50%",
        vectorEffect: "non-scaling-stroke",
        width: "100",
      })}
      <text textAnchor="middle" x="50" y="50">
        Label
      </text>
    </svg>
  );
  const svg = document.querySelector("svg");
  expect(svg?.getAttribute("viewBox")).toBe("0 0 100 100");
  expect(svg?.getAttribute("preserveAspectRatio")).toBe("xMidYMid meet");
  expect(
    document.querySelector("linearGradient")?.getAttribute("gradientUnits")
  ).toBe("userSpaceOnUse");
  expect(
    document.querySelector("clipPath")?.getAttribute("clipPathUnits")
  ).toBe("objectBoundingBox");
  const rect = document.querySelector("svg > rect");
  expect(rect?.getAttribute("vector-effect")).toBe("non-scaling-stroke");
  expect(rect?.getAttribute("paint-order")).toBe("stroke");
  expect(rect?.getAttribute("marker-end")).toBe("url(#renderer-compat-arrow)");
  expect(rect?.getAttribute("shape-rendering")).toBe("crispEdges");
  expect(rect?.getAttribute("transform-origin")).toBe("50% 50%");
  expect(document.querySelector("text")?.getAttribute("text-anchor")).toBe(
    "middle"
  );
  const stops = document.querySelectorAll("stop");
  expect(stops).toHaveLength(1);
  for (const stop of stops) {
    expect(stop.getAttribute("stop-color")).toBe("currentColor");
    expect(stop.getAttribute("stop-opacity")).toBe("0.25");
    expect(getComputedStyle(stop).stopOpacity).toBe("0.25");
  }
});

function CheckboxAndRadioChangeControl({ events }: { events: string[] }) {
  const [checked, setChecked] = useState(false);
  const [choice, setChoice] = useState("first");
  const alertsId = useId();
  const firstId = useId();
  const secondId = useId();
  return (
    <div>
      <label htmlFor={alertsId}>
        {createElement("input", {
          checked,
          id: alertsId,
          onChange: (event: ChangeEvent<HTMLInputElement>) => {
            const shiftKey =
              "shiftKey" in event.nativeEvent &&
              event.nativeEvent.shiftKey === true;
            events.push(
              `checkbox:${event.type}:${String(event.target.checked)}:shift=${String(shiftKey)}`
            );
            setChecked(event.target.checked);
          },
          type: "checkbox",
        })}
        Enable alerts
      </label>
      <label htmlFor={firstId}>
        {createElement("input", {
          checked: choice === "first",
          id: firstId,
          name: "compat-choice",
          onChange: (event: ChangeEvent<HTMLInputElement>) => {
            events.push(`radio-first:${event.type}:${event.target.value}`);
            setChoice(event.target.value);
          },
          type: "radio",
          value: "first",
        })}
        First option
      </label>
      <label htmlFor={secondId}>
        {createElement("input", {
          checked: choice === "second",
          id: secondId,
          name: "compat-choice",
          onChange: (event: ChangeEvent<HTMLInputElement>) => {
            events.push(`radio-second:${event.type}:${event.target.value}`);
            setChoice(event.target.value);
          },
          type: "radio",
          value: "second",
        })}
        Second option
      </label>
    </div>
  );
}

test("matches React onChange semantics for checkboxes (with Shift modifier) and re-clicked radio inputs", async () => {
  const events: string[] = [];
  await render(<CheckboxAndRadioChangeControl events={events} />);

  await page.getByRole("checkbox", { name: "Enable alerts" }).click({
    modifiers: ["Shift"],
  });
  await page.getByRole("checkbox", { name: "Enable alerts" }).click();
  await page.getByRole("radio", { name: "Second option" }).click();
  await page.getByRole("radio", { name: "Second option" }).click();

  expect(events).toEqual([
    "checkbox:change:true:shift=true",
    "checkbox:change:false:shift=false",
    "radio-second:change:second",
  ]);
});

test("a canceled checkbox change preserves form data and the next proposed value", async () => {
  const attempts: boolean[] = [];
  await render(
    <form method="post" name="options">
      <Checkbox
        aria-label="Include"
        checked={true}
        name="include"
        onCheckedChange={(value, details) => {
          attempts.push(value);
          details.cancel();
        }}
      />
      {createElement("input", {
        "aria-label": "Uncontrolled",
        name: "other",
        type: "checkbox",
      })}
    </form>
  );
  const form = document.forms.namedItem("options");
  if (!form) {
    throw new Error("Missing options form");
  }
  const include = page.getByRole("checkbox", { name: "Include" });
  await include.click();
  const included = new FormData(form).has("include");
  await include.click();
  await page.getByRole("checkbox", { name: "Uncontrolled" }).click();
  expect({
    attempts,
    included,
    other: new FormData(form).has("other"),
  }).toEqual({
    attempts: [false, false],
    included: true,
    other: true,
  });
});

test("a form sees each portaled edit before blur, with no duplicate on blur", async () => {
  const values: string[] = [];
  await render(
    <form
      method="post"
      onChange={(event) => {
        if (event.target instanceof HTMLInputElement) {
          values.push(event.target.value);
        }
      }}
    >
      {createPortal(<Input aria-label="Portal search" />, document.body)}
    </form>
  );
  await page.getByRole("textbox", { name: "Portal search" }).click();
  await page.keyboard.press("a");
  await page.keyboard.press("b");
  expect(values).toEqual(["a", "ab"]);
  await page.keyboard.press("Tab");
  expect(values).toEqual(["a", "ab"]);
});

test("stopping a portaled checkbox change does not stop the click", async () => {
  const events: string[] = [];
  await render(
    <Button
      onChange={() => {
        events.push("ancestor change");
      }}
      onChangeCapture={() => {
        events.push("ancestor capture");
      }}
      onClick={() => {
        events.push("ancestor click");
      }}
    >
      Choose columns
      {createPortal(
        createElement("input", {
          "aria-label": "Portal checkbox",
          onChange: (event: ChangeEvent<HTMLInputElement>) => {
            event.stopPropagation();
            events.push("target change");
          },
          type: "checkbox",
        }),
        document.body
      )}
    </Button>
  );
  await page.getByRole("checkbox", { name: "Portal checkbox" }).click();
  expect(events).toEqual([
    "ancestor click",
    "ancestor capture",
    "target change",
  ]);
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

test("propagates capture and bubble events across nested portals in React tree order without leaking to physical DOM ancestors", async () => {
  const events: string[] = [];
  const outerHost = document.createElement("div");
  const innerHost = document.createElement("div");
  outerHost.append(innerHost);
  const view = await render(
    <>
      {createElement("div", {
        onClick: () => {
          events.push("physical-click");
        },
        onClickCapture: () => {
          events.push("physical-click-capture");
        },
        onPointerDown: () => {
          events.push("physical-pointer-bubble");
        },
        onPointerDownCapture: () => {
          events.push("physical-pointer-capture");
        },
        ref: (node: HTMLDivElement | null) => {
          if (node && outerHost.parentNode !== node) {
            node.append(outerHost);
          }
        },
      })}
      <NestedPortalPropagation
        events={events}
        innerHost={innerHost}
        outerHost={outerHost}
      />
    </>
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

function NestedPortalInsideDomAncestor({
  events,
  outerHost,
}: {
  events: string[];
  outerHost: HTMLElement;
}) {
  const [innerHost, setInnerHost] = useState<HTMLDivElement | null>(null);
  return (
    <div
      onPointerDown={() => {
        events.push("outer-bubble");
      }}
      onPointerDownCapture={() => {
        events.push("outer-capture");
      }}
    >
      {createPortal(
        <div
          onPointerDown={() => {
            events.push("middle-bubble");
          }}
          onPointerDownCapture={() => {
            events.push("middle-capture");
          }}
        >
          <div ref={setInnerHost} />
          {innerHost
            ? createPortal(
                <Button
                  onPointerDown={() => {
                    events.push("target-bubble");
                  }}
                >
                  Nested DOM portal trigger
                </Button>,
                innerHost
              )
            : null}
        </div>,
        outerHost
      )}
    </div>
  );
}

test("preserves logical React event order when an inner portal mounts inside a middle DOM-and-logical ancestor", async () => {
  const events: string[] = [];
  const outerHost = document.createElement("div");
  document.body.append(outerHost);
  const view = await render(
    <NestedPortalInsideDomAncestor events={events} outerHost={outerHost} />
  );
  try {
    await page
      .getByRole("button", { name: "Nested DOM portal trigger" })
      .click();
    expect(events).toEqual([
      "outer-capture",
      "middle-capture",
      "target-bubble",
      "middle-bubble",
      "outer-bubble",
    ]);
  } finally {
    await view.unmount();
    outerHost.remove();
  }
});

function SelfHostedPortalAncestor({
  events,
  stopAtMiddle,
}: {
  events: string[];
  stopAtMiddle: boolean;
}) {
  const [outerNode, setOuterNode] = useState<HTMLDivElement | null>(null);
  return (
    <div
      onPointerDown={() => {
        events.push("outer-bubble");
      }}
      onPointerDownCapture={() => {
        events.push("outer-capture");
      }}
      ref={setOuterNode}
    >
      <div
        onPointerDown={(event) => {
          events.push("middle-bubble");
          if (stopAtMiddle) {
            event.stopPropagation();
          }
        }}
        onPointerDownCapture={() => {
          events.push("middle-capture");
        }}
      >
        {outerNode
          ? createPortal(
              <Button
                onPointerDown={() => {
                  events.push("target-bubble");
                }}
              >
                Self-hosted portal trigger
              </Button>,
              outerNode
            )
          : null}
      </div>
    </div>
  );
}

test("coordinates capture, bubble, and stopPropagation when a logical ancestor is itself the portal host", async () => {
  const fullEvents: string[] = [];
  const fullView = await render(
    <SelfHostedPortalAncestor events={fullEvents} stopAtMiddle={false} />
  );
  try {
    await page
      .getByRole("button", { name: "Self-hosted portal trigger" })
      .click();
    expect(fullEvents).toEqual([
      "outer-capture",
      "middle-capture",
      "target-bubble",
      "middle-bubble",
      "outer-bubble",
    ]);
  } finally {
    await fullView.unmount();
  }

  const stoppedEvents: string[] = [];
  const stoppedView = await render(
    <SelfHostedPortalAncestor events={stoppedEvents} stopAtMiddle={true} />
  );
  try {
    await page
      .getByRole("button", { name: "Self-hosted portal trigger" })
      .click();
    expect(stoppedEvents).toEqual([
      "outer-capture",
      "middle-capture",
      "target-bubble",
      "middle-bubble",
    ]);
  } finally {
    await stoppedView.unmount();
  }
});
