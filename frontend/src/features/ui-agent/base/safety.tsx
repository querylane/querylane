import type { ReactNode } from "react";
import { useState } from "react";
import { BaseUiAnchorContext } from "./anchor";
import type { BaseUiSafetyProps } from "./safety-context";
import {
  BaseUiModalContext,
  BaseUiSafetyContext,
  useBaseUiSafety,
} from "./safety-context";

const observeSafetyMarkers = (element: HTMLElement, update: () => void) => {
  const observer = new MutationObserver(update);

  for (
    let ancestor: HTMLElement | null = element;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    observer.observe(ancestor, {
      attributes: true,
      attributeFilter: [
        "data-agent-hidden",
        "data-agent-secret",
        "data-agent-confirm",
      ],
    });
  }

  return () => {
    observer.disconnect();
  };
};

const BaseUiSafetyBoundary = ({
  markers,
  modal = false,
  children,
}: {
  markers: unknown;
  modal?: boolean;
  children: ReactNode;
}) => {
  const inherited = useBaseUiSafety(markers);
  const [anchorSafety, setAnchorSafety] = useState<BaseUiSafetyProps>({});

  const safety = {
    "data-agent-hidden":
      inherited["data-agent-hidden"] ?? anchorSafety["data-agent-hidden"],
    "data-agent-secret":
      inherited["data-agent-secret"] ?? anchorSafety["data-agent-secret"],
    "data-agent-confirm":
      inherited["data-agent-confirm"] ?? anchorSafety["data-agent-confirm"],
  };

  const watchAnchor = (element: HTMLElement) => {
    const update = () => {
      const { agentConfirm } =
        element.parentElement?.closest<HTMLElement>("[data-agent-confirm]")
          ?.dataset ?? {};

      const next = {
        "data-agent-hidden":
          Boolean(
            element.parentElement?.closest(
              '[data-agent-hidden]:not([data-agent-hidden="false"])'
            )
          ) || undefined,
        "data-agent-secret":
          Boolean(
            element.parentElement?.closest(
              '[data-agent-secret]:not([data-agent-secret="false"])'
            )
          ) || undefined,
        "data-agent-confirm": agentConfirm,
      };

      setAnchorSafety((current) =>
        current["data-agent-confirm"] === next["data-agent-confirm"] &&
        current["data-agent-hidden"] === next["data-agent-hidden"] &&
        current["data-agent-secret"] === next["data-agent-secret"]
          ? current
          : next
      );
    };

    update();

    return observeSafetyMarkers(element, update);
  };

  const registerAnchor = (element: HTMLElement | null) =>
    element?.hasAttribute("aria-expanded") === true
      ? watchAnchor(element)
      : undefined;

  return (
    <BaseUiAnchorContext value={registerAnchor}>
      <BaseUiModalContext value={modal}>
        <BaseUiSafetyContext value={safety}>{children}</BaseUiSafetyContext>
      </BaseUiModalContext>
    </BaseUiAnchorContext>
  );
};

export { BaseUiSafetyBoundary };
