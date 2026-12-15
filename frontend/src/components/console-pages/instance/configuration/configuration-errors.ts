"use client";

import type { InstanceProtoForm } from "@/components/console-pages/instance/configuration/instance-config-protoform";
import { findFirstErrorMessage } from "@/components/console-pages/instance/configuration/instance-config-protoform";
import { formErrorMessages } from "@/features/new-instance/label-errors";
import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import { normalizeAppUiError } from "@/lib/errors/normalize";
import { handleAsyncAction } from "@/lib/ui-action";
import { waitForNextFrame } from "@/lib/wait-for-next-frame";
import type { InstanceSchema } from "@/protogen/querylane/console/v1alpha1/instance_pb";

const REQUIRED_ERROR_BY_FIELD = {
  database: "Default database is required.",
  displayName: "Display name is required.",
  host: "Host is required.",
  password: "Password is required.",
  username: "Username is required.",
} as const;

const PORT_ERROR = "Port must be between 1 and 65535.";

const SSL_NEGOTIATION_ERROR =
  "Direct SSL negotiation requires SSL mode require, verify-ca, or verify-full.";

interface InstanceConfigurationFieldErrors {
  database: string | undefined;
  displayName: string | undefined;
  host: string | undefined;
  labels: string | undefined;
  password: string | undefined;
  port: string | undefined;
  sslMode: string | undefined;
  sslNegotiation: string | undefined;
  username: string | undefined;
}

const focusInstanceConfigurationInvalidField = (field: string) => {
  handleAsyncAction(async () => {
    await waitForNextFrame();

    const fields = [
      ...document.querySelectorAll<HTMLElement>("[data-instance-config-field]"),
    ].filter((element) => {
      const { instanceConfigField } = element.dataset;

      return instanceConfigField === field;
    });

    const target =
      fields.find(
        (element) => element.getAttribute("aria-invalid") === "true"
      ) ?? fields[0];

    target?.focus();
  })();
};

const getInstanceSaveDisabledReason = ({
  credentialKeyMissing,
  hasUnsavedChanges,
  needsReplacementPassword,
  pending,
}: {
  credentialKeyMissing: boolean;
  hasUnsavedChanges: boolean;
  needsReplacementPassword: boolean;
  pending: boolean;
}) => {
  if (credentialKeyMissing) {
    return "Configure QUERYLANE_INSTANCE_SECRET_KEY and restart Querylane before saving.";
  }

  if (needsReplacementPassword) {
    return "Re-enter the password before saving.";
  }

  return hasUnsavedChanges || pending ? null : "No changes to save.";
};

const localErrorMessage = (error: unknown, fallback: string) => {
  const hasLocalError =
    error !== null &&
    error !== undefined &&
    error !== false &&
    error !== "" &&
    error !== 0;

  if (
    error !== null &&
    typeof error === "object" &&
    "type" in error &&
    error.type === "server"
  ) {
    return findFirstErrorMessage(error) ?? fallback;
  }

  return hasLocalError ? fallback : undefined;
};

const surfaceSaveError = ({
  error,
  form,
  onInvalidSave,
}: {
  error: unknown;
  form: InstanceProtoForm;
  onInvalidSave: (message?: string) => void;
}) => {
  const serverOutcome = form.setServerErrors(error);

  if (serverOutcome.handled && serverOutcome.unmapped.length === 0) {
    onInvalidSave();

    return;
  }

  if (serverOutcome.unmapped.length > 0) {
    onInvalidSave(
      serverOutcome.unmapped.map((violation) => violation.description).join(" ")
    );

    return;
  }

  const uiError = normalizeAppUiError(error, {
    action: "save instance configuration",
    area: "console.instance.configuration",
    source: "mutation",
    surface: "inline",
  });

  onInvalidSave(uiError.message);
};

const configurationFieldErrors = (
  errors: UseProtoFormReturn<typeof InstanceSchema>["formState"]["errors"],
  labelsError: string | undefined
) => {
  const fieldErrors = {
    database: localErrorMessage(
      errors.config?.database,
      REQUIRED_ERROR_BY_FIELD.database
    ),
    displayName: localErrorMessage(
      errors.displayName,
      REQUIRED_ERROR_BY_FIELD.displayName
    ),
    host: localErrorMessage(errors.config?.host, REQUIRED_ERROR_BY_FIELD.host),
    labels:
      labelsError ?? (formErrorMessages(errors.labels).join("\n") || undefined),
    password: localErrorMessage(
      errors.config?.password,
      REQUIRED_ERROR_BY_FIELD.password
    ),
    port: localErrorMessage(errors.config?.port, PORT_ERROR),
    sslMode: findFirstErrorMessage(errors.config?.sslMode),
    sslNegotiation: localErrorMessage(
      errors.config?.sslNegotiation,
      SSL_NEGOTIATION_ERROR
    ),
    username: localErrorMessage(
      errors.config?.username,
      REQUIRED_ERROR_BY_FIELD.username
    ),
  };

  return fieldErrors;
};

export type { InstanceConfigurationFieldErrors };

export {
  configurationFieldErrors,
  focusInstanceConfigurationInvalidField,
  getInstanceSaveDisabledReason,
  SSL_NEGOTIATION_ERROR,
  surfaceSaveError,
};
