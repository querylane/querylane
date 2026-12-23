import { withSource } from "@ui-sdk/core/observe";
import { isUnknownArray } from "@/lib/value-guards";
import { waitForNextFrame } from "@/lib/wait-for-next-frame";

const HIDDEN = '[data-agent-hidden]:not([data-agent-hidden="false"])';

const SECRET = '[data-agent-secret]:not([data-agent-secret="false"])';

const publicText = (element: HTMLElement) => {
  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT
  );

  const text: string[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (
      !node.parentElement?.closest(`${HIDDEN},${SECRET},[aria-hidden="true"]`)
    ) {
      text.push(node.textContent ?? "");
    }
  }

  return text.join("").trim();
};

const baseUiChoices = (element: HTMLElement) => {
  const id = element.getAttribute("aria-controls");

  const popup =
    id !== null && id.length > 0
      ? element.ownerDocument.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
      : null;

  return [
    ...(popup?.querySelectorAll<HTMLElement>('[role="option"], [role="tab"]') ??
      []),
  ].flatMap((item) => {
    if (item.closest(`${HIDDEN},${SECRET}`)) {
      return [];
    }

    const { querylaneLabel } = item.dataset;
    const rawValue = encodedValue(item);

    return [
      {
        element: item,
        value: choiceKey(rawValue),
        rawValue,
        label: querylaneLabel ?? publicText(item),
        disabled:
          item.getAttribute("aria-disabled") === "true" ||
          item.matches(":disabled"),
      },
    ];
  });
};

const choiceKey = (value: unknown) => {
  if (typeof value === "string") {
    return value;
  }

  const serialized: unknown = JSON.stringify(value);

  return typeof serialized === "string" ? serialized : "";
};

const encodedValue = (element: HTMLElement) => {
  const { querylaneAgentValue: encoded } = element.dataset;

  if (encoded === undefined) {
    return encoded;
  }

  try {
    const value: unknown = JSON.parse(encoded);

    return value;
  } catch {
    return null;
  }
};

const isSecret = (element: HTMLElement) =>
  Boolean(element.closest(SECRET)) ||
  (element instanceof HTMLInputElement && element.type === "password");

const publicValue = (element: HTMLElement) => {
  if (isSecret(element)) {
    return "[redacted]";
  }

  return element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
    ? element.value
    : encodedValue(element);
};

const checkedState = (element: HTMLElement) => {
  const checked = element.getAttribute("aria-checked");

  return checked === "mixed" ? ("mixed" as const) : checked === "true";
};

const baseUiState = (element: HTMLElement) => {
  const available = !element.closest(HIDDEN);
  const { querylaneAgentReadonly } = element.dataset;

  return {
    value: available ? publicValue(element) : undefined,
    checked: checkedState(element),
    open:
      element.getAttribute("aria-expanded") === "true" ||
      Object.hasOwn(element.dataset, "open"),
    disabled:
      element.matches(":disabled") ||
      element.getAttribute("aria-disabled") === "true" ||
      element.getAttribute("aria-readonly") === "true" ||
      querylaneAgentReadonly === "true" ||
      ((element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement) &&
        element.readOnly),
    required:
      element.hasAttribute("required") ||
      element.getAttribute("aria-required") === "true",
    available,
  };
};

const requireBaseUiTarget = (element: HTMLElement | undefined) => {
  if (element?.isConnected !== true) {
    throw new Error("This Base UI control is no longer mounted.");
  }

  const state = baseUiState(element);

  if (!state.available || state.disabled) {
    throw new Error("This Base UI control is unavailable or read-only.");
  }

  return element;
};

const setBaseUiOpen = (element: HTMLElement, open: unknown) => {
  requireBaseUiTarget(element);

  if (typeof open !== "boolean") {
    throw new TypeError("Open must be true or false.");
  }

  if (baseUiState(element).open !== open) {
    if (element.hasAttribute("aria-expanded")) {
      element.click();
    } else if (open) {
      throw new Error("This control has no closed trigger to open.");
    } else {
      element.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    }
  }
};

const validateNativeValue = (
  element: HTMLInputElement | HTMLTextAreaElement,
  requested: string
) => {
  if (element instanceof HTMLInputElement) {
    const probe = element.ownerDocument.createElement("input");

    for (const name of ["type", "min", "max", "step"]) {
      const attribute = element.getAttribute(name);

      if (attribute !== null) {
        probe.setAttribute(name, attribute);
      }
    }

    probe.value = requested;

    if (probe.value !== requested) {
      throw new TypeError(
        "The requested value is invalid for this input type."
      );
    }
  }
};

const setNativeBaseUiValue = async (
  element: HTMLInputElement | HTMLTextAreaElement,
  value: unknown
) => {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TypeError("Input value must be text or a number.");
  }

  const requested = String(value);

  validateNativeValue(element, requested);

  const prototype =
    element instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLTextAreaElement.prototype;

  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");

  if (!descriptor?.set) {
    throw new Error("The native value setter is unavailable.");
  }

  descriptor.set.call(element, requested);

  const accepted = element.dispatchEvent(
    new Event("input", { bubbles: true, cancelable: true })
  );

  if (!accepted) {
    throw new Error("The app refused the requested value.");
  }

  await waitForNextFrame();

  if (
    !element.isConnected ||
    (!isSecret(element) && element.value !== requested)
  ) {
    throw new Error("The app refused the requested value.");
  }
};

const setBaseUiChecked = async (element: HTMLElement, checked: unknown) => {
  if (typeof checked !== "boolean") {
    throw new TypeError("Checked must be true or false.");
  }

  const current = baseUiState(element).checked;

  if (current === "mixed" && !checked) {
    throw new Error(
      "Clear a mixed checkbox manually; the native toggle would select it instead."
    );
  }

  if (current !== checked) {
    element.click();
  }

  await waitForNextFrame();

  if (baseUiState(element).checked !== checked) {
    throw new Error("The app refused the checked state.");
  }
};

const selectedTargets = (element: HTMLElement, value: unknown) => {
  const requested = isUnknownArray(value) ? value : [value];
  const choices = baseUiChoices(element);

  return requested.map((requestedValue) => {
    const matches = choices.filter(
      (candidate) =>
        candidate.value === choiceKey(requestedValue) ||
        candidate.label === requestedValue
    );

    const choice = matches.length === 1 ? matches[0] : undefined;

    if (
      !choice ||
      choice.disabled ||
      choice.element.closest("[data-agent-confirm]")
    ) {
      throw new Error(
        "Choose one enabled, unambiguous item from this control."
      );
    }

    return choice;
  });
};

const selectionChanges = (element: HTMLElement, value: unknown) => {
  const targets = selectedTargets(element, value);

  const { querylaneAgentMultiple } = element.dataset;
  const multiple = querylaneAgentMultiple === "true";

  if (!multiple && targets.length !== 1) {
    throw new TypeError("Choose exactly one item for this control.");
  }

  if (!multiple) {
    return targets.filter(
      (choice) => choice.element.getAttribute("aria-selected") !== "true"
    );
  }

  const keys = new Set(targets.map((choice) => choice.value));

  const changes = baseUiChoices(element).filter((choice) => {
    const selected = choice.element.getAttribute("aria-selected") === "true";

    return selected !== keys.has(choice.value);
  });

  if (
    changes.some(
      (choice) =>
        choice.disabled ||
        choice.element.closest("[data-agent-confirm]") !== null
    )
  ) {
    throw new Error("A selected item cannot be changed by the agent.");
  }

  return changes;
};

const selectionMatches = (element: HTMLElement, expected: string[]) => {
  const actual = baseUiState(element).value;

  if (!isUnknownArray(actual)) {
    return expected.includes(choiceKey(actual));
  }

  const keys = new Set(expected);

  return (
    actual.length === keys.size &&
    actual.every((item) => keys.has(choiceKey(item)))
  );
};

const setBaseUiValue = async (
  element: HTMLElement,
  value: unknown,
  guard: () => void
) => {
  requireBaseUiTarget(element);

  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  ) {
    await setNativeBaseUiValue(element, value);

    return;
  }

  setBaseUiOpen(element, true);

  await waitForNextFrame();

  guard();

  const expected = selectedTargets(element, value).map(
    (choice) => choice.value
  );

  const changes = selectionChanges(element, value);

  const pending = changes.values();

  const applyNext = async () => {
    const next = pending.next();

    if (next.done === true) {
      return;
    }

    guard();

    const { element: target } = next.value;

    requireBaseUiTarget(target);

    withSource("agent", () => {
      target.click();
    });

    await waitForNextFrame();

    await applyNext();
  };

  await applyNext();

  guard();

  if (!selectionMatches(element, expected)) {
    throw new Error("The app refused the requested selection.");
  }
};

export {
  baseUiState,
  choiceKey,
  requireBaseUiTarget,
  setBaseUiChecked,
  setBaseUiOpen,
  setBaseUiValue,
};
