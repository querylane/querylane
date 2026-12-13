"use client";

import type { ChangeSource } from "@ui-sdk/core";
import { CircleExclamationPoint } from "lucide-react";
import { useId } from "react";
import { Controller } from "react-hook-form";
import {
  focusInstanceConfigurationInvalidField,
  type InstanceConfigurationFieldErrors,
} from "@/components/console-pages/instance/configuration/configuration-errors";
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
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/querylane-ui/feedback/alert";
import { Button } from "@/components/ui/buttons/button";
import { Input } from "@/components/ui/forms/input";
import { SelectContent } from "@/components/ui/forms/select/popup";
import { Select, SelectTrigger } from "@/components/ui/forms/select/select";
import type { DraftKey } from "@/features/agent-drafts/instance-draft";

function InstanceCredentialAlert({
  credentialGuidanceId,
  credentialKeyMissing,
  credentialsUnreadable,
  instance,
}: {
  credentialGuidanceId: string;
  credentialKeyMissing: boolean;
  credentialsUnreadable: boolean;
  instance: InstanceRecord;
}) {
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
          <Button
            onClick={() => {
              focusInstanceConfigurationInvalidField("password");
            }}
            size="sm"
            variant="outline"
          >
            Re-enter password
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}

function InstanceConfigurationFields({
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
  onDraftFieldChange: (
    key: DraftKey,
    value: unknown,
    source: ChangeSource
  ) => boolean;
}) {
  const displayNameId = useId();
  const hostId = useId();
  const portId = useId();
  const databaseId = useId();
  const usernameId = useId();
  const passwordId = useId();
  const sslModeId = useId();
  const sslNegotiationId = useId();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        <label className="text-sm" htmlFor={displayNameId}>
          Display name
        </label>
        <Controller
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <Input
              aria-invalid={Boolean(fieldErrors.displayName)}
              data-instance-config-field="displayName"
              disabled={isConfigManaged}
              id={displayNameId}
              name={field.name}
              onBlur={() => {
                field.onBlur();
              }}
              onValueChange={(value, details) => {
                if (!onDraftFieldChange("displayName", value, details.source)) {
                  details.cancel();
                }
              }}
              ref={field.ref}
              value={field.value ?? ""}
            />
          )}
        />
        <FieldError error={fieldErrors.displayName} />
      </div>
      <div className="space-y-2">
        <label className="text-sm" htmlFor={hostId}>
          Host
        </label>
        <Controller
          control={form.control}
          name="config.host"
          render={({ field }) => (
            <Input
              aria-invalid={Boolean(fieldErrors.host)}
              data-instance-config-field="host"
              disabled={isConfigManaged}
              id={hostId}
              name={field.name}
              onBlur={() => {
                field.onBlur();
              }}
              onValueChange={(value) => {
                field.onChange(value);
              }}
              ref={field.ref}
              value={field.value ?? ""}
            />
          )}
        />
        <FieldError error={fieldErrors.host} />
      </div>
      <div className="space-y-2">
        <label className="text-sm" htmlFor={portId}>
          Port
        </label>
        <Controller
          control={form.control}
          name="config.port"
          render={({ field }) => (
            <Input
              aria-invalid={Boolean(fieldErrors.port)}
              data-instance-config-field="port"
              disabled={isConfigManaged}
              id={portId}
              name={field.name}
              onBlur={() => {
                field.onBlur();
              }}
              onValueChange={(value) => {
                field.onChange(value === "" ? Number.NaN : Number(value));
              }}
              ref={field.ref}
              type="number"
              value={Number.isFinite(field.value) ? String(field.value) : ""}
            />
          )}
        />
        <FieldError error={fieldErrors.port} />
      </div>
      <div className="space-y-2">
        <label className="text-sm" htmlFor={databaseId}>
          Default database
        </label>
        <Controller
          control={form.control}
          name="config.database"
          render={({ field }) => (
            <Input
              aria-invalid={Boolean(fieldErrors.database)}
              data-instance-config-field="database"
              disabled={isConfigManaged}
              id={databaseId}
              name={field.name}
              onBlur={() => {
                field.onBlur();
              }}
              onValueChange={(value) => {
                field.onChange(value);
              }}
              ref={field.ref}
              value={field.value ?? ""}
            />
          )}
        />
        <FieldError error={fieldErrors.database} />
      </div>
      <div className="space-y-2">
        <label className="text-sm" htmlFor={usernameId}>
          Username
        </label>
        <Controller
          control={form.control}
          name="config.username"
          render={({ field }) => (
            <Input
              aria-invalid={Boolean(fieldErrors.username)}
              data-instance-config-field="username"
              disabled={isConfigManaged}
              id={usernameId}
              name={field.name}
              onBlur={() => {
                field.onBlur();
              }}
              onValueChange={(value) => {
                field.onChange(value);
              }}
              ref={field.ref}
              value={field.value ?? ""}
            />
          )}
        />
        <FieldError error={fieldErrors.username} />
      </div>
      <div className="space-y-2">
        <label className="text-sm" htmlFor={passwordId}>
          Password
        </label>
        <Controller
          control={form.control}
          name="config.password"
          render={({ field }) => (
            <PasswordInput
              aria-describedby={
                credentialsUnreadable ? credentialGuidanceId : undefined
              }
              aria-invalid={Boolean(fieldErrors.password)}
              data-instance-config-field="password"
              disabled={isConfigManaged}
              id={passwordId}
              name={field.name}
              onBlur={() => {
                field.onBlur();
              }}
              onValueChange={(value) => {
                field.onChange(value);
              }}
              ref={field.ref}
              value={field.value ?? ""}
            />
          )}
        />
        <FieldError error={fieldErrors.password} />
      </div>
      <div className="grid gap-4 lg:col-span-2 lg:grid-cols-2">
        <div className="space-y-2">
          <label className="text-sm" htmlFor={sslModeId}>
            SSL mode
          </label>
          <Select
            disabled={isConfigManaged}
            onValueChange={(value, details) => {
              if (!onDraftFieldChange("sslMode", value, details.source)) {
                details.cancel();
              }
            }}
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
            onValueChange={(value, details) => {
              if (
                !onDraftFieldChange("sslNegotiation", value, details.source)
              ) {
                details.cancel();
              }
            }}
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
}

export { InstanceConfigurationFields, InstanceCredentialAlert };
