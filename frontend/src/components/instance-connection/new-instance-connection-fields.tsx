import { Link2 } from "lucide-react";
import type { ChangeEvent } from "react";
import { useId, useState } from "react";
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
import type { CreateInstanceFormState } from "@/features/new-instance/workflow";
import {
  formatUnsupportedPostgresConnectionParameters,
  parsePostgresConnectionString,
} from "@/lib/postgres/connection-string";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  CreateInstanceFieldName,
  CreateInstanceFormErrors,
} from "@/routes/new-instance-validation";

const getCreateInstanceFieldErrorDescription = (
  formErrors: CreateInstanceFormErrors,
  field: CreateInstanceFieldName,
  id: string
) => (isNonEmptyString(formErrors[field]) ? `${id}-error` : undefined);

const ConnectionStringFeedback = ({
  error,
  errorId,
  warning,
}: {
  error: string | null;
  errorId: string;
  warning: string | null;
}) => {
  if (!((error ?? "") || isNonEmptyString(warning))) {
    return (
      <p className="text-xs text-muted-foreground">
        You’ll still pick a display name separately.
      </p>
    );
  }

  return (
    <>
      {isNonEmptyString(error) ? (
        <p className="text-sm text-destructive" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
      {isNonEmptyString(warning) ? (
        <output className="block text-sm text-warning-700 dark:text-warning-300">
          {warning}
        </output>
      ) : null}
    </>
  );
};

const CreateInstanceTextField = ({
  field,
  formErrors,
  formState,
  id,
  label,
  placeholder,
  type = "text",
  updateField,
}: {
  field: CreateInstanceFieldName;
  formErrors: CreateInstanceFormErrors;
  formState: CreateInstanceFormState;
  id: string;
  label: string;
  placeholder?: string | undefined;
  type?: "number" | "password" | "text" | undefined;
  updateField: (field: CreateInstanceFieldName, value: string) => void;
}) => {
  const error = formErrors[field];

  const sharedProps = {
    "aria-describedby": getCreateInstanceFieldErrorDescription(
      formErrors,
      field,
      id
    ),
    "aria-invalid": isNonEmptyString(error) ? true : undefined,
    id,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      updateField(field, event.target.value);
    },
    placeholder,
    value: formState[field],
  };

  return (
    <div className="space-y-2">
      <label className="text-sm" htmlFor={id}>
        {label}
      </label>
      {type === "password" ? (
        <PasswordInput {...sharedProps} />
      ) : (
        <Input {...sharedProps} type={type} />
      )}
      {isNonEmptyString(error) ? (
        <p className="text-sm text-destructive" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
};

const CreateInstanceConnectionFields = ({
  formErrors,
  formState,
  updateField,
}: {
  formErrors: CreateInstanceFormErrors;
  formState: CreateInstanceFormState;
  updateField: (field: CreateInstanceFieldName, value: string) => void;
}) => {
  const connectionStringId = useId();
  const connectionStringErrorId = `${connectionStringId}-error`;
  const displayNameId = useId();
  const hostId = useId();
  const portId = useId();
  const databaseId = useId();
  const usernameId = useId();
  const passwordId = useId();

  const [connectionStringError, setConnectionStringError] = useState<
    string | null
  >(null);

  const [connectionStringWarning, setConnectionStringWarning] = useState<
    string | null
  >(null);

  const [connectionStringValue, setConnectionStringValue] = useState("");

  const handleApplyConnectionString = () => {
    const parsed = parsePostgresConnectionString(connectionStringValue);

    if (!parsed) {
      setConnectionStringError(
        "Invalid DSN. Expected format: postgres://user:password@host:port/database"
      );

      return;
    }

    setConnectionStringError(null);

    setConnectionStringWarning(
      formatUnsupportedPostgresConnectionParameters(
        parsed.unsupportedParameters
      )
    );

    updateField("host", parsed.host);

    updateField("port", String(parsed.port));

    updateField("database", parsed.database);

    updateField("username", parsed.username);

    updateField("password", parsed.password);

    updateField("sslMode", parsed.sslMode);

    updateField("sslNegotiation", parsed.sslNegotiation);

    setConnectionStringValue("");
  };

  const applyOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      handleApplyConnectionString();
    }
  };

  const changeConnectionString = (value: string) => {
    setConnectionStringValue(value);

    setConnectionStringError(null);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-md border border-border/70 bg-background p-2 text-muted-foreground">
            <Link2 className="size-4" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-medium">Paste a DSN to prefill</div>
            <p className="text-sm text-muted-foreground">
              Querylane will fill the host, port, database, username, password,
              and SSL mode from your PostgreSQL connection string.
            </p>
          </div>
        </div>
        <label className="text-sm" htmlFor={connectionStringId}>
          Connection string
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            aria-describedby={
              isNonEmptyString(connectionStringError)
                ? connectionStringErrorId
                : undefined
            }
            aria-invalid={
              isNonEmptyString(connectionStringError) ? true : undefined
            }
            data-agent-secret={true}
            id={connectionStringId}
            onKeyDown={applyOnEnter}
            onValueChange={changeConnectionString}
            placeholder="postgres://user:password@host:5432/database?sslmode=require"
            value={connectionStringValue}
          />
          <Button
            disabled={connectionStringValue.trim().length === 0}
            onClick={handleApplyConnectionString}
            type="button"
            variant="outline"
          >
            Apply DSN
          </Button>
        </div>
        <ConnectionStringFeedback
          error={connectionStringError}
          errorId={connectionStringErrorId}
          warning={connectionStringWarning}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CreateInstanceTextField
          field="displayName"
          formErrors={formErrors}
          formState={formState}
          id={displayNameId}
          label="Display name"
          placeholder="Customer Analytics DB"
          updateField={updateField}
        />
        <CreateInstanceTextField
          field="host"
          formErrors={formErrors}
          formState={formState}
          id={hostId}
          label="Host"
          placeholder="localhost"
          updateField={updateField}
        />
        <CreateInstanceTextField
          field="port"
          formErrors={formErrors}
          formState={formState}
          id={portId}
          label="Port"
          type="number"
          updateField={updateField}
        />
        <CreateInstanceTextField
          field="database"
          formErrors={formErrors}
          formState={formState}
          id={databaseId}
          label="Default database"
          updateField={updateField}
        />
        <CreateInstanceTextField
          field="username"
          formErrors={formErrors}
          formState={formState}
          id={usernameId}
          label="Username"
          updateField={updateField}
        />
        <CreateInstanceTextField
          field="password"
          formErrors={formErrors}
          formState={formState}
          id={passwordId}
          label="Password"
          type="password"
          updateField={updateField}
        />
        <CreateInstanceSslModeField
          formErrors={formErrors}
          formState={formState}
          updateField={updateField}
        />
        <CreateInstanceSslNegotiationField
          formErrors={formErrors}
          formState={formState}
          updateField={updateField}
        />
      </div>
    </div>
  );
};

const CreateInstanceSslModeField = ({
  formErrors,
  formState,
  updateField,
}: {
  formErrors: CreateInstanceFormErrors;
  formState: CreateInstanceFormState;
  updateField: (field: CreateInstanceFieldName, value: string) => void;
}) => {
  const sslModeId = useId();

  const changeSslMode = (value: CreateInstanceFormState["sslMode"] | null) => {
    if (value) {
      updateField("sslMode", value);
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-sm" htmlFor={sslModeId}>
        SSL mode
      </label>
      <Select onValueChange={changeSslMode} value={formState.sslMode}>
        <SelectTrigger
          aria-describedby={getCreateInstanceFieldErrorDescription(
            formErrors,
            "sslMode",
            sslModeId
          )}
          aria-invalid={isNonEmptyString(formErrors.sslMode) ? true : undefined}
          className="w-full"
          id={sslModeId}
        >
          <SslModeSelectValue value={formState.sslMode} />
        </SelectTrigger>
        <SelectContent className="w-[22rem] max-w-(--available-width) min-w-0">
          <SslModeSelectItems />
        </SelectContent>
      </Select>
      {isNonEmptyString(formErrors.sslMode) ? (
        <p className="text-sm text-destructive" id={`${sslModeId}-error`}>
          {formErrors.sslMode}
        </p>
      ) : null}
    </div>
  );
};

const CreateInstanceSslNegotiationField = ({
  formErrors,
  formState,
  updateField,
}: {
  formErrors: CreateInstanceFormErrors;
  formState: CreateInstanceFormState;
  updateField: (field: CreateInstanceFieldName, value: string) => void;
}) => {
  const sslNegotiationId = useId();

  const changeSslNegotiation = (
    value: CreateInstanceFormState["sslNegotiation"] | null
  ) => {
    if (value) {
      updateField("sslNegotiation", value);
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-sm" htmlFor={sslNegotiationId}>
        SSL negotiation
      </label>
      <Select
        onValueChange={changeSslNegotiation}
        value={formState.sslNegotiation}
      >
        <SelectTrigger
          aria-describedby={getCreateInstanceFieldErrorDescription(
            formErrors,
            "sslNegotiation",
            sslNegotiationId
          )}
          aria-invalid={
            isNonEmptyString(formErrors.sslNegotiation) ? true : undefined
          }
          className="w-full"
          id={sslNegotiationId}
        >
          <SslNegotiationSelectValue value={formState.sslNegotiation} />
        </SelectTrigger>
        <SelectContent className="w-[22rem] max-w-(--available-width) min-w-0">
          <SslNegotiationSelectItems />
        </SelectContent>
      </Select>
      {isNonEmptyString(formErrors.sslNegotiation) ? (
        <p
          className="text-sm text-destructive"
          id={`${sslNegotiationId}-error`}
        >
          {formErrors.sslNegotiation}
        </p>
      ) : null}
    </div>
  );
};

export { CreateInstanceConnectionFields };
