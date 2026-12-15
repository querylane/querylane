"use client";

import { CatchBoundary } from "@tanstack/react-router";
import type { ChangeSource } from "@ui-sdk/core";
import { CircleCheck, CircleExclamationPoint, Save } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
} from "react";
import { useWatch } from "react-hook-form";
import {
  configurationFieldErrors,
  focusInstanceConfigurationInvalidField,
  getInstanceSaveDisabledReason,
  SSL_NEGOTIATION_ERROR,
  surfaceSaveError,
} from "@/components/console-pages/instance/configuration/configuration-errors";
import {
  InstanceConfigurationFields,
  InstanceCredentialAlert,
} from "@/components/console-pages/instance/configuration/configuration-fields";
import type { InstanceLabelEntry } from "@/components/console-pages/instance/configuration/instance-config-model";
import {
  labelsToEntries,
  labelsToMap,
} from "@/components/console-pages/instance/configuration/instance-config-model";
import {
  createInstanceFormDefaults,
  createInstanceUpdate,
  normalizeInstanceProtoForm,
} from "@/components/console-pages/instance/configuration/instance-config-protoform";
import { InstanceConfigurationLabels } from "@/components/console-pages/instance/configuration/instance-configuration-labels";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import { useDraftFields } from "@/components/console-pages/instance/configuration/use-draft-fields";
import { SectionCard } from "@/components/console-pages/layout/console-layout";
import { DisabledReasonButton } from "@/components/ui/buttons/disabled-reason-button";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/querylane/feedback/alert";
import { useAgentDraftStore } from "@/features/agent-drafts/agent-draft-state";
import { labelRowErrors } from "@/features/new-instance/label-errors";
import { useAgentAccessStore } from "@/features/user-settings/agent-access";
import { useProtoForm } from "@/hooks/use-proto-form/use-proto-form";
import { formatSslMode, formatSslNegotiation } from "@/lib/postgres/ssl/enums";
import { isDirectSslNegotiationMode } from "@/lib/postgres/ssl/negotiation";
import { handleAsyncAction } from "@/lib/ui-action";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  Instance_CredentialState,
  InstanceSchema,
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const LazyAgentDraftPanel = lazy(async () => {
  const { AgentDraftPanel } = await import(
    "@/features/agent-drafts/agent-draft-panel"
  );

  return { default: AgentDraftPanel };
});

const waitForDraftHistory = () => {
  useAgentDraftStore.setState({ reviewPending: true });

  return () => {
    useAgentDraftStore.setState({ reviewPending: false });
  };
};

const LoadingDraftReview = () => {
  useLayoutEffect(waitForDraftHistory, []);

  return (
    <output className="block" data-agent-hidden={true}>
      Loading draft review…
    </output>
  );
};

const AgentDraftUnavailable = () => (
  <p
    className="mt-4 text-sm text-destructive"
    data-agent-hidden={true}
    role="alert"
  >
    Draft review is unavailable. Reload the page to try again. Existing draft
    fields have not been saved.
  </p>
);

const instanceConfigurationDescription = (
  isConfigManaged: boolean,
  isReadOnly: boolean
) => {
  if (isConfigManaged) {
    return "Connection details are read-only because this instance is managed in the server configuration file. Update that file and restart Querylane to make changes.";
  }

  if (isReadOnly) {
    return "Connection details are read-only with your current permissions.";
  }

  return "Update the registered connection details used by Querylane.";
};

const InstanceConfigurationSection = ({
  canEdit,
  formNotice,
  instance,
  isConfigManaged,
  onInvalidSave,
  onSave,
  pending,
}: {
  canEdit?: boolean | undefined;
  formNotice: { message: string; variant: "error" | "success" } | null;
  instance: InstanceRecord;
  isConfigManaged: boolean;
  onInvalidSave: (message?: string) => void;
  onSave: (
    editedInstance: ReturnType<typeof createInstanceFormDefaults>,
    updatePaths: string[]
  ) => unknown;
  pending: boolean;
}) => {
  const isReadOnly = isConfigManaged || canEdit === false;
  const agentEnabled = useAgentAccessStore((state) => state.enabled);
  const credentialGuidanceId = useId();
  const formDefaults = createInstanceFormDefaults(instance);

  const form = useProtoForm(InstanceSchema, {
    defaultValues: formDefaults,
    mode: "onChange",
    serverPathPrefix: "instance",
    validationScope: "modified-fields",
  });

  const values = useWatch({ control: form.control });

  const [labels, setLabels] = useState<InstanceLabelEntry[]>(() =>
    labelsToEntries(instance.labels)
  );

  const [labelsError, setLabelsError] = useState<string>();
  const [labelFocusRequest, setLabelFocusRequest] = useState(0);

  const focusRejectedLabelAfterCommit =
    function focusRejectedLabelAfterCommit() {
      if (labelFocusRequest > 0) {
        focusInstanceConfigurationInvalidField("labels");
      }
    };

  useEffect(focusRejectedLabelAfterCommit, [labelFocusRequest]);

  const requestLabelFocus = () => {
    setLabelFocusRequest((request) => request + 1);
  };

  const credentialsUnreadable =
    instance.credentialState !== Instance_CredentialState.UNSPECIFIED;

  const credentialKeyMissing =
    instance.credentialState === Instance_CredentialState.KEY_MISSING;

  const needsReplacementPassword =
    instance.credentialState === Instance_CredentialState.UNREADABLE &&
    !isNonEmptyString(values.config?.password);

  const saveDisabledReason = getInstanceSaveDisabledReason({
    credentialKeyMissing,
    hasUnsavedChanges:
      createInstanceUpdate(form, instance).updatePaths.length > 0,
    needsReplacementPassword,
    pending,
  });

  const { errors } = form.formState;
  const fieldErrors = configurationFieldErrors(errors, labelsError);

  const sslMode = formatSslMode(
    values.config?.sslMode ?? PostgresConfig_SslMode.UNSPECIFIED
  );

  const sslNegotiation = formatSslNegotiation(
    values.config?.sslNegotiation ?? PostgresConfig_SslNegotiation.UNSPECIFIED
  );

  if (sslNegotiation === "direct" && !isDirectSslNegotiationMode(sslMode)) {
    fieldErrors.sslNegotiation ??= SSL_NEGOTIATION_ERROR;
  }

  const handleLabelsChange = (nextLabels: InstanceLabelEntry[]) => {
    setLabels(nextLabels);

    setLabelsError(undefined);

    form.setValue("labels", labelsToMap(nextLabels), {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const draftValue = {
    displayName: values.displayName ?? "",
    labels,
    sslMode,
    sslNegotiation,
  };

  const { changeDraftField, draft, draftRefusal, onReviewUnavailable } =
    useDraftFields({
      draftValue,
      form,
      isReadOnly,
      onLabelsChange: handleLabelsChange,
      pending,
    });

  const requestInvalidLabelFocus = () => {
    if (form.getFieldState("labels").invalid) {
      requestLabelFocus();
    }
  };

  const handleSaveClick = async () => {
    const hasBlankLabel = labels.some((label) => label.key.trim().length === 0);

    if (hasBlankLabel) {
      setLabelsError("Label keys cannot be empty.");

      onInvalidSave();

      requestLabelFocus();

      return;
    }

    normalizeInstanceProtoForm(form);

    const isValid = await form.trigger(undefined, { shouldFocus: true });

    if (!isValid) {
      onInvalidSave();

      requestInvalidLabelFocus();

      return;
    }

    const update = createInstanceUpdate(form, instance);

    if (update.updatePaths.length === 0) {
      return;
    }

    form.clearServerErrorContext();

    const clearSavedDraft = useAgentDraftStore.getState().clearDraft;

    const error = await onSave(update.instance, update.updatePaths);

    const saveFailed = Boolean(error);

    if (saveFailed) {
      surfaceSaveError({ error, form, onInvalidSave });

      requestInvalidLabelFocus();
    } else {
      clearSavedDraft?.();
    }
  };

  const sectionDescription = instanceConfigurationDescription(
    isConfigManaged,
    isReadOnly
  );

  const handleLabelDraftChange = (
    value: InstanceLabelEntry[],
    source: ChangeSource = "programmatic"
  ) => changeDraftField("labels", value, source);

  const getDraftResetKey = () => instance.name;

  return (
    <SectionCard
      action={
        isReadOnly ? null : (
          <DisabledReasonButton
            data-agent-confirm="Updates the saved instance connection. Ask the person to save these changes manually."
            disabled={pending}
            disabledReason={saveDisabledReason}
            onClick={handleAsyncAction(handleSaveClick)}
            size="sm"
          >
            <Save className="size-4" />
            Save changes
          </DisabledReasonButton>
        )
      }
      description={sectionDescription}
      title="Configuration"
    >
      <InstanceCredentialAlert
        credentialGuidanceId={credentialGuidanceId}
        credentialKeyMissing={credentialKeyMissing}
        credentialsUnreadable={credentialsUnreadable}
        instance={instance}
      />

      <InstanceConfigurationFields
        credentialGuidanceId={credentialGuidanceId}
        credentialsUnreadable={credentialsUnreadable}
        fieldErrors={fieldErrors}
        form={form}
        isConfigManaged={isReadOnly}
        onDraftFieldChange={changeDraftField}
        sslMode={sslMode}
        sslNegotiation={sslNegotiation}
      />

      <InstanceConfigurationLabels
        error={fieldErrors.labels}
        isConfigManaged={isReadOnly}
        labels={labels}
        onChange={handleLabelDraftChange}
        rowErrors={labelRowErrors(errors.labels, labels, labelsError)}
      />

      {agentEnabled ? (
        <CatchBoundary
          errorComponent={AgentDraftUnavailable}
          getResetKey={getDraftResetKey}
          onCatch={onReviewUnavailable}
        >
          <Suspense fallback={<LoadingDraftReview />}>
            <LazyAgentDraftPanel draft={draft} />
          </Suspense>
        </CatchBoundary>
      ) : null}
      {draftRefusal === null ? null : (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {draftRefusal}
        </p>
      )}
      <InstanceConfigurationNotice formNotice={formNotice} />
    </SectionCard>
  );
};

const InstanceConfigurationNotice = ({
  formNotice,
}: {
  formNotice: { message: string; variant: "error" | "success" } | null;
}) => {
  if (!formNotice) {
    return null;
  }

  return (
    <Alert
      className="mt-4"
      variant={formNotice.variant === "error" ? "destructive" : "default"}
    >
      {formNotice.variant === "error" ? (
        <CircleExclamationPoint className="size-4" />
      ) : (
        <CircleCheck className="size-4 text-positive-600" />
      )}
      <AlertTitle>
        {formNotice.variant === "error" ? "Could not save" : "Saved"}
      </AlertTitle>
      <AlertDescription>{formNotice.message}</AlertDescription>
    </Alert>
  );
};

export { InstanceConfigurationSection };
