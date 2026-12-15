"use client";

import type { ChangeDetails, ChangeSource } from "@ui-sdk/core";
import { CircleExclamationPoint } from "lucide-react";
import { useId } from "react";
import { useController } from "react-hook-form";
import type { InstanceConfigurationFieldErrors } from "@/components/console-pages/instance/configuration/configuration-errors";
import { focusInstanceConfigurationInvalidField } from "@/components/console-pages/instance/configuration/configuration-errors";
import type { InstanceProtoForm } from "@/components/console-pages/instance/configuration/instance-config-protoform";
import { FieldError } from "@/components/console-pages/instance/configuration/instance-configuration-field-error";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import { PasswordInput } from "@/components/form-controls/password-input";
import {
  SslModeSelectItems,
  SslModeSelectValue,
} from "@/components/instance-connection/ssl-mode-select";
import {
  SslNegotiationSelectItems,
  SslNegotiationSelectValue,
} from "@/components/instance-connection/ssl-negotiation-select";
import { Button } from "@/components/ui/buttons/button";
import { Input } from "@/components/ui/forms/input";
import { SelectContent } from "@/components/ui/forms/select/popup";
import { Select, SelectTrigger } from "@/components/ui/forms/select/select";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/querylane/feedback/alert";
import type { DraftKey } from "@/features/agent-drafts/instance-draft";

const handleReenterPassword = () => {
  focusInstanceConfigurationInvalidField("password");
};

const InstanceCredentialAlert = ({
  credentialGuidanceId,
  credentialKeyMissing,
  credentialsUnreadable,
  instance,
}: {
  credentialGuidanceId: string;
  credentialKeyMissing: boolean;
  credentialsUnreadable: boolean;
  instance: InstanceRecord;
}) => {
  if (!credentialsUnreadable) {
    return null;
  }

  const description = credentialKeyMissing
    ? instance.credentialError ||
      "Configure QUERYLANE_INSTANCE_SECRET_KEY and restart Querylane before replacing the password."
    : "Stored credentials can’t be read. Enter the password again to restore access.";

  return (
    <Alert presentation="responsive-action" variant="destructive">
      <CircleExclamationPoint aria-hidden="true" />
      <AlertTitle>Credentials need attention</AlertTitle>
      <AlertDescription id={credentialGuidanceId}>
        {description}
      </AlertDescription>
      {credentialKeyMissing ? null : (
        <AlertAction className="static col-start-2 mt-2 justify-self-start sm:absolute sm:mt-0">
          <Button onClick={handleReenterPassword} size="sm" variant="outline">
            Re-enter password
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
};

type ConfigurationInputKey =
  | "displayName"
  | "host"
  | "port"
  | "database"
  | "username"
  | "password";

const INPUT_LABELS = {
  database: "Default database",
  displayName: "Display name",
  host: "Host",
  password: "Password",
  port: "Port",
  username: "Username",
} satisfies Record<ConfigurationInputKey, string>;

type DraftFieldChange = (
  key: DraftKey,
  value: unknown,
  source: ChangeSource
) => boolean;

const ConfigurationInputField = ({
  control,
  disabled,
  error,
  fieldKey,
  id,
  describedBy,
  onValueChange,
}: {
  control: InstanceProtoForm["control"];
  disabled: boolean;
  error: string | undefined;
  fieldKey: ConfigurationInputKey;
  id: string;
  describedBy?: string | undefined;
  onValueChange?: (
    value: string,
    details: ChangeDetails<"input-change">
  ) => void;
}) => {
  const name:
    | "displayName"
    | `config.${Exclude<ConfigurationInputKey, "displayName">}` =
    fieldKey === "displayName" ? fieldKey : `config.${fieldKey}`;

  const { field } = useController({ control, name });

  const handleBlur = () => {
    field.onBlur();
  };

  const handleInputChange = (text: string) => {
    if (fieldKey === "port") {
      field.onChange(text === "" ? Number.NaN : Number(text));
    } else {
      field.onChange(text);
    }
  };

  const inputProps = {
    "aria-describedby": describedBy,
    "aria-invalid": Boolean(error),
    "data-instance-config-field": fieldKey,
    disabled,
    id,
    name: field.name,
    onBlur: handleBlur,
    onValueChange: onValueChange ?? handleInputChange,
    ref: field.ref,
  };

  const portText = Number.isFinite(field.value) ? String(field.value) : "";
  const value = fieldKey === "port" ? portText : (field.value ?? "");

  return (
    <div className="space-y-2">
      <label className="text-sm" htmlFor={id}>
        {INPUT_LABELS[fieldKey]}
      </label>
      {fieldKey === "password" ? (
        <PasswordInput {...inputProps} value={value} />
      ) : (
        <Input
          {...inputProps}
          type={fieldKey === "port" ? "number" : undefined}
          value={value}
        />
      )}
      <FieldError error={error} />
    </div>
  );
};

const InstanceConfigurationFields = ({
  credentialGuidanceId,
  credentialsUnreadable,
  fieldErrors,
  form,
  isConfigManaged,
  sslMode,
  sslNegotiation,
  onDraftFieldChange,
}: {
  credentialGuidanceId: string;
  credentialsUnreadable: boolean;
  fieldErrors: InstanceConfigurationFieldErrors;
  form: InstanceProtoForm;
  isConfigManaged: boolean;
  sslMode: string;
  sslNegotiation: string;
  onDraftFieldChange: DraftFieldChange;
}) => {
  const displayNameId = useId();
  const hostId = useId();
  const portId = useId();
  const databaseId = useId();
  const usernameId = useId();
  const passwordId = useId();
  const sslModeId = useId();
  const sslNegotiationId = useId();

  const handleDisplayNameChange = (
    value: string,
    details: ChangeDetails<"input-change">
  ) => {
    if (!onDraftFieldChange("displayName", value, details.source)) {
      details.cancel();
    }
  };

  const handleSslModeChange = (
    value: string | null,
    details: ChangeDetails<"item-press">
  ) => {
    if (!onDraftFieldChange("sslMode", value, details.source)) {
      details.cancel();
    }
  };

  const handleSslNegotiationChange = (
    value: string | null,
    details: ChangeDetails<"item-press">
  ) => {
    if (!onDraftFieldChange("sslNegotiation", value, details.source)) {
      details.cancel();
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ConfigurationInputField
        control={form.control}
        disabled={isConfigManaged}
        error={fieldErrors.displayName}
        fieldKey="displayName"
        id={displayNameId}
        onValueChange={handleDisplayNameChange}
      />
      <ConfigurationInputField
        control={form.control}
        disabled={isConfigManaged}
        error={fieldErrors.host}
        fieldKey="host"
        id={hostId}
      />
      <ConfigurationInputField
        control={form.control}
        disabled={isConfigManaged}
        error={fieldErrors.port}
        fieldKey="port"
        id={portId}
      />
      <ConfigurationInputField
        control={form.control}
        disabled={isConfigManaged}
        error={fieldErrors.database}
        fieldKey="database"
        id={databaseId}
      />
      <ConfigurationInputField
        control={form.control}
        disabled={isConfigManaged}
        error={fieldErrors.username}
        fieldKey="username"
        id={usernameId}
      />
      <ConfigurationInputField
        control={form.control}
        describedBy={credentialsUnreadable ? credentialGuidanceId : undefined}
        disabled={isConfigManaged}
        error={fieldErrors.password}
        fieldKey="password"
        id={passwordId}
      />
      <div className="grid gap-4 lg:col-span-2 lg:grid-cols-2">
        <div className="space-y-2">
          <label className="text-sm" htmlFor={sslModeId}>
            SSL mode
          </label>
          <Select
            disabled={isConfigManaged}
            onValueChange={handleSslModeChange}
            value={sslMode}
          >
            <SelectTrigger
              aria-invalid={Boolean(fieldErrors.sslMode)}
              className="w-full"
              data-instance-config-field="sslMode"
              id={sslModeId}
            >
              <SslModeSelectValue value={sslMode} />
            </SelectTrigger>
            <SelectContent className="w-[22rem] max-w-(--available-width) min-w-0">
              <SslModeSelectItems />
            </SelectContent>
          </Select>
          <FieldError error={fieldErrors.sslMode} />
        </div>
        <div className="space-y-2">
          <label className="text-sm" htmlFor={sslNegotiationId}>
            SSL negotiation
          </label>
          <Select
            disabled={isConfigManaged}
            onValueChange={handleSslNegotiationChange}
            value={sslNegotiation}
          >
            <SelectTrigger
              aria-invalid={Boolean(fieldErrors.sslNegotiation)}
              className="w-full"
              data-instance-config-field="sslNegotiation"
              id={sslNegotiationId}
            >
              <SslNegotiationSelectValue value={sslNegotiation} />
            </SelectTrigger>
            <SelectContent className="w-[22rem] max-w-(--available-width) min-w-0">
              <SslNegotiationSelectItems />
            </SelectContent>
          </Select>
          <FieldError error={fieldErrors.sslNegotiation} />
        </div>
      </div>
    </div>
  );
};

export { InstanceConfigurationFields, InstanceCredentialAlert };
