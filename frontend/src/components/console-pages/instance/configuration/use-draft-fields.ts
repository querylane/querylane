import type { ChangeDetails, ChangeSource } from "@ui-sdk/core";
import { announce } from "@ui-sdk/core";
import { withSource } from "@ui-sdk/core/observe";
import { usePrimitive } from "@ui-sdk/react/primitive";
import { useState } from "react";
import type { InstanceProtoForm } from "@/components/console-pages/instance/configuration/instance-config-protoform";
import type {
  DraftKey,
  InstanceDraftValue,
} from "@/features/agent-drafts/instance-draft";
import {
  agentDraftChangeError,
  instanceDraft,
} from "@/features/agent-drafts/instance-draft";
import { useAgentAccessStore } from "@/features/user-settings/agent-access";
import { toSslMode, toSslNegotiation } from "@/lib/postgres/ssl/enums";

const useDraftFields = ({
  draftValue,
  form,
  isReadOnly,
  onLabelsChange,
  pending,
}: {
  draftValue: InstanceDraftValue;
  form: InstanceProtoForm;
  isReadOnly: boolean;
  onLabelsChange: (labels: InstanceDraftValue["labels"]) => void;
  pending: boolean;
}) => {
  const [draftRefusal, setDraftRefusal] = useState<string | null>(null);

  const allowDraftChange = (
    key: DraftKey,
    value: unknown,
    details: Pick<ChangeDetails, "source" | "cancel">
  ) => {
    let reason: string | null = null;

    if (details.source === "agent") {
      reason = pending
        ? "Wait for the current save to finish."
        : agentDraftChangeError(draftValue, key, value);
    }

    if (reason !== null) {
      details.cancel();

      setDraftRefusal(
        `The agent request was refused: ${reason} Existing draft fields were kept.`
      );

      announce(reason);

      return false;
    }

    setDraftRefusal(null);

    return true;
  };

  const draft = usePrimitive(instanceDraft, {
    ...draftValue,
    disabled: isReadOnly,
    pending,
    onDisplayNameChange(value, details) {
      if (allowDraftChange("displayName", value, details)) {
        form.setValue("displayName", value, {
          shouldDirty: true,
          shouldTouch: details.source === "agent",
          shouldValidate: true,
        });
      }
    },
    onLabelsChange(value, details) {
      if (allowDraftChange("labels", value, details)) {
        onLabelsChange(value);
      }
    },
    onSslModeChange(value, details) {
      if (allowDraftChange("sslMode", value, details)) {
        form.setValue("config.sslMode", toSslMode(value), {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        });
      }
    },
    onSslNegotiationChange(value, details) {
      if (allowDraftChange("sslNegotiation", value, details)) {
        form.setValue("config.sslNegotiation", toSslNegotiation(value), {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        });
      }
    },
  });

  const changeDraftField = (
    key: DraftKey,
    value: unknown,
    source: ChangeSource
  ) =>
    withSource(source, () => {
      switch (key) {
        case "displayName": {
          return draft.api.setDisplayName(value);
        }
        case "labels": {
          return draft.api.setLabels(value);
        }
        case "sslMode": {
          return draft.api.setSslMode(value);
        }
        case "sslNegotiation": {
          return draft.api.setSslNegotiation(value);
        }
        default: {
          return false;
        }
      }
    });

  const onReviewUnavailable = () => {
    setDraftRefusal(
      "Draft review is unavailable. Agent access was disabled; existing fields have not been saved. Reload to try again."
    );

    useAgentAccessStore.getState().setEnabled(false);
  };

  return { changeDraftField, draft, draftRefusal, onReviewUnavailable };
};

export { useDraftFields };
