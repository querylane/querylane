import type { ChangeDetails, PropSchema } from "@ui-sdk/core";
import { createChange, definePrimitive } from "@ui-sdk/core";
import type { InstanceLabelEntry } from "@/components/console-pages/instance/configuration/instance-config-model";
import { getSslModeOption } from "@/lib/postgres/ssl/modes";
import {
  getSslNegotiationOption,
  isDirectSslNegotiationMode,
} from "@/lib/postgres/ssl/negotiation";
import { isRecord, isUnknownArray } from "@/lib/value-guards";

interface InstanceDraftValue {
  displayName: string;
  labels: InstanceLabelEntry[];
  sslMode: string;
  sslNegotiation: string;
}

type InstanceDraftReason = "imperative" | "input-change" | "item-press";

interface InstanceDraftOptions extends InstanceDraftValue {
  disabled?: boolean;
  onDisplayNameChange?: (
    value: string,
    details: ChangeDetails<InstanceDraftReason>
  ) => void;
  onLabelsChange?: (
    value: InstanceLabelEntry[],
    details: ChangeDetails<InstanceDraftReason>
  ) => void;
  onSslModeChange?: (
    value: string,
    details: ChangeDetails<InstanceDraftReason>
  ) => void;
  onSslNegotiationChange?: (
    value: string,
    details: ChangeDetails<InstanceDraftReason>
  ) => void;
  pending?: boolean;
}

const DRAFT_KEYS = [
  "displayName",
  "labels",
  "sslMode",
  "sslNegotiation",
] as const;

type DraftKey = (typeof DRAFT_KEYS)[number];

const isDraftLabel = (candidate: unknown): candidate is InstanceLabelEntry => {
  if (!isRecord(candidate)) {
    return false;
  }

  const { id, key, value } = candidate;

  return (
    typeof id === "string" &&
    id.length > 0 &&
    typeof key === "string" &&
    typeof value === "string"
  );
};

const isInstanceDraftValue = (value: unknown): value is InstanceDraftValue => {
  if (!isRecord(value)) {
    return false;
  }

  const { displayName, sslMode, sslNegotiation, labels } = value;

  return (
    typeof displayName === "string" &&
    typeof sslMode === "string" &&
    typeof sslNegotiation === "string" &&
    isUnknownArray(labels) &&
    labels.every((label) => isDraftLabel(label)) &&
    new Set(labels.map((label) => label.id)).size === labels.length
  );
};

const optionsSchema = {
  displayName: "string",
  labels: "value",
  sslMode: "string",
  sslNegotiation: "string",
  disabled: "boolean",
  pending: "boolean",
  onDisplayNameChange: "callback",
  onLabelsChange: "callback",
  onSslModeChange: "callback",
  onSslNegotiationChange: "callback",
} satisfies PropSchema<InstanceDraftOptions>;

const draftText = (value: unknown) => {
  if (typeof value !== "string") {
    throw new TypeError("Draft text values must be strings.");
  }

  return value;
};

const instanceDraft = Object.assign(
  definePrimitive({
    name: "instance-draft",
    controlled: [...DRAFT_KEYS],
    options: optionsSchema,
    state: (options: InstanceDraftOptions) => ({
      displayName: options.displayName,
      labels: options.labels,
      sslMode: options.sslMode,
      sslNegotiation: options.sslNegotiation,
      disabled: Boolean(options.disabled) || Boolean(options.pending),
    }),
    sync: (options) => ({
      displayName: options.displayName,
      labels: options.labels,
      sslMode: options.sslMode,
      sslNegotiation: options.sslNegotiation,
      disabled: Boolean(options.disabled) || Boolean(options.pending),
    }),
    api: (context) => {
      const change = createChange(context);

      return {
        setDisplayName(value: unknown) {
          if (context.options().disabled === true) {
            return false;
          }

          return change("displayName", draftText(value), {
            reason: "input-change",
          });
        },
        setLabels(value: unknown) {
          if (
            !(
              isUnknownArray(value) &&
              value.every((label) => isDraftLabel(label))
            ) ||
            new Set(value.map((label) => label.id)).size !== value.length
          ) {
            throw new Error(
              "Labels need unique ids and text key/value fields."
            );
          }

          if (context.options().disabled === true) {
            return false;
          }

          return change(
            "labels",
            value.map(({ id, key, value: labelValue }) => ({
              id,
              key,
              value: labelValue,
            })),
            { reason: "input-change" }
          );
        },
        setSslMode(value: unknown) {
          if (context.options().disabled === true) {
            return false;
          }

          return change("sslMode", draftText(value), { reason: "item-press" });
        },
        setSslNegotiation(value: unknown) {
          if (context.options().disabled === true) {
            return false;
          }

          return change("sslNegotiation", draftText(value), {
            reason: "item-press",
          });
        },
      };
    },
    slots: (slot) => ({
      root: slot({
        role: "group",
        attrs: (state) => ({
          "data-querylane-agent-draft": "",
          "aria-disabled": state.disabled ? "true" : undefined,
        }),
      }),
    }),
    agent: {
      actions: [
        "setDisplayName",
        "setLabels",
        "setSslMode",
        "setSslNegotiation",
      ],
    },
  }),
  { options: optionsSchema }
);

const agentDraftChangeError = (
  current: InstanceDraftValue,
  key: DraftKey,
  next: unknown
) => {
  const proposed = { ...current, [key]: next };

  if (!isInstanceDraftValue(proposed)) {
    return "The proposed draft field has an invalid shape.";
  }

  if (key === "displayName" && !proposed.displayName.trim()) {
    return "The instance display name cannot be empty.";
  }

  if (key === "labels" && proposed.labels.some((label) => !label.key.trim())) {
    return "Agent label edits need non-empty label keys.";
  }

  if (key === "sslMode" || key === "sslNegotiation") {
    return invalidDraftTls(proposed);
  }

  return null;
};

const invalidDraftTls = (proposed: InstanceDraftValue) => {
  if (
    !(
      getSslModeOption(proposed.sslMode) &&
      getSslNegotiationOption(proposed.sslNegotiation)
    )
  ) {
    return "Choose a supported TLS setting.";
  }

  if (
    proposed.sslNegotiation === "direct" &&
    !isDirectSslNegotiationMode(proposed.sslMode)
  ) {
    return "Direct SSL negotiation requires SSL mode require or stronger.";
  }

  return null;
};

export type { DraftKey, InstanceDraftOptions, InstanceDraftValue };

export { agentDraftChangeError, DRAFT_KEYS, instanceDraft };
