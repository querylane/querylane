import { createContext, useContext } from "react";
import { isRecord } from "@/lib/value-guards";

interface BaseUiSafetyProps {
  "data-agent-confirm"?: string | undefined;
  "data-agent-hidden"?: boolean | string | undefined;
  "data-agent-secret"?: boolean | string | undefined;
}

const BaseUiModalContext = createContext(false);

const BaseUiSafetyContext = createContext<BaseUiSafetyProps>({});

const marked = (value: unknown) =>
  value !== undefined && value !== false && value !== "false";

const readSafety = (props: unknown) => {
  if (!isRecord(props)) {
    return {} satisfies BaseUiSafetyProps;
  }

  return {
    "data-agent-hidden": marked(props["data-agent-hidden"]) || undefined,
    "data-agent-secret": marked(props["data-agent-secret"]) || undefined,
    "data-agent-confirm":
      typeof props["data-agent-confirm"] === "string"
        ? props["data-agent-confirm"]
        : undefined,
  } satisfies BaseUiSafetyProps;
};

const useBaseUiSafety = (props?: unknown) => {
  const inherited = useContext(BaseUiSafetyContext);
  const own = readSafety(props);

  return {
    "data-agent-hidden":
      marked(inherited["data-agent-hidden"]) ||
      marked(own["data-agent-hidden"]) ||
      undefined,
    "data-agent-secret":
      marked(inherited["data-agent-secret"]) ||
      marked(own["data-agent-secret"]) ||
      undefined,
    "data-agent-confirm":
      inherited["data-agent-confirm"] ?? own["data-agent-confirm"],
  } satisfies BaseUiSafetyProps;
};

const baseUiModal = (markers: unknown, fallback: boolean) => {
  if (!isRecord(markers)) {
    return fallback;
  }

  const { modal } = markers;

  return modal === undefined ? fallback : modal !== false;
};

const useBaseUiModal = () => useContext(BaseUiModalContext);

export type { BaseUiSafetyProps };

export {
  BaseUiModalContext,
  BaseUiSafetyContext,
  baseUiModal,
  useBaseUiModal,
  useBaseUiSafety,
};
