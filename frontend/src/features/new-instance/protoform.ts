import {
  formErrorMessages,
  labelRowErrors,
} from "@/features/new-instance/label-errors";
import type { CreateInstanceFormState } from "@/features/new-instance/workflow";
import { toSslMode, toSslNegotiation } from "@/lib/postgres/ssl/enums";
import { isNonEmptyString } from "@/lib/value-guards";
import type {
  CreateInstanceFieldName,
  CreateInstanceFormErrors,
  CreateInstanceInvalidFieldName,
} from "@/routes/new-instance-validation";
import { validateCreateInstanceForm } from "@/routes/new-instance-validation";
import type { CreateInstanceProtoForm } from "./defaults";
import { labelsToMap } from "./defaults";

const FOCUS_ORDER = [
  "displayName",
  "host",
  "port",
  "database",
  "username",
  "password",
  "sslNegotiation",
  "instanceId",
  "labels",
] as const satisfies readonly CreateInstanceInvalidFieldName[];

const setCreateInstanceProtoField = (
  form: CreateInstanceProtoForm,
  field: CreateInstanceFieldName,
  value: string
) => {
  const options = {
    shouldDirty: true,
    shouldTouch: true,
    shouldValidate: false,
  } as const;

  switch (field) {
    case "displayName": {
      form.setValue("displayName", value, options);

      break;
    }
    case "database": {
      form.setValue("config.database", value, options);

      break;
    }
    case "host": {
      form.setValue("config.host", value, options);

      break;
    }
    case "password": {
      form.setValue("config.password", value, options);

      break;
    }
    case "sslMode": {
      form.setValue("config.sslMode", toSslMode(value), options);

      break;
    }
    case "sslNegotiation": {
      form.setValue("config.sslNegotiation", toSslNegotiation(value), options);

      break;
    }
    case "username": {
      form.setValue("config.username", value, options);

      break;
    }
    case "port": {
      form.setValue("config.port", Number(value), options);

      break;
    }
    case "instanceId": {
      break;
    }
    default: {
      const unsupportedField: never = field;

      throw new Error(
        `Unsupported create-instance field: ${String(unsupportedField)}`
      );
    }
  }
};

const clearCreateInstanceProtoError = (
  form: CreateInstanceProtoForm,
  field: CreateInstanceFieldName
) => {
  switch (field) {
    case "displayName": {
      form.clearErrors("displayName");

      break;
    }
    case "database": {
      form.clearErrors("config.database");

      break;
    }
    case "host": {
      form.clearErrors("config.host");

      break;
    }
    case "password": {
      form.clearErrors("config.password");

      break;
    }
    case "port": {
      form.clearErrors("config.port");

      break;
    }
    case "sslMode": {
      form.clearErrors("config.sslMode");

      break;
    }
    case "sslNegotiation": {
      form.clearErrors("config.sslNegotiation");

      break;
    }
    case "username": {
      form.clearErrors("config.username");

      break;
    }
    case "instanceId": {
      break;
    }
    default: {
      const unsupportedField: never = field;

      throw new Error(
        `Unsupported create-instance field: ${String(unsupportedField)}`
      );
    }
  }
};

const errorMessage = (error: unknown) =>
  formErrorMessages(error).join("\n") || undefined;

const PROTO_FIELDS = [
  ["database", "config.database"],
  ["displayName", "displayName"],
  ["host", "config.host"],
  ["password", "config.password"],
  ["port", "config.port"],
  ["sslMode", "config.sslMode"],
  ["sslNegotiation", "config.sslNegotiation"],
  ["username", "config.username"],
  ["labels", "labels"],
] as const;

const getCreateInstanceProtoErrors = (
  form: CreateInstanceProtoForm,
  supplementalErrors: CreateInstanceFormErrors
) => {
  const protoErrors: CreateInstanceFormErrors = {};

  for (const [field, path] of PROTO_FIELDS) {
    const message = errorMessage(form.getFieldState(path).error);

    if (isNonEmptyString(message)) {
      protoErrors[field] = message;
    }
  }

  return {
    ...protoErrors,
    ...supplementalErrors,
  } satisfies CreateInstanceFormErrors;
};

const syncCreateInstanceProtoValues = (
  form: CreateInstanceProtoForm,
  formState: CreateInstanceFormState
) => {
  const options = {
    shouldDirty: true,
    shouldTouch: false,
    shouldValidate: false,
  } as const;

  form.setValue("displayName", formState.displayName.trim(), options);

  form.setValue("config.host", formState.host.trim(), options);

  form.setValue("config.port", Number(formState.port.trim()) || 0, options);

  form.setValue("config.database", formState.database.trim(), options);

  form.setValue("config.username", formState.username.trim(), options);

  form.setValue("config.password", formState.password, options);

  form.setValue("labels", labelsToMap(formState.labels), options);
};

const validateCreateInstanceProtoForm = async (
  form: CreateInstanceProtoForm,
  formState: CreateInstanceFormState
) => {
  syncCreateInstanceProtoValues(form, formState);

  await form.trigger();

  const friendlyErrors = validateCreateInstanceForm(formState).errors;
  const errors = getCreateInstanceProtoErrors(form, friendlyErrors);

  errors.labelRows = labelRowErrors(
    form.getFieldState("labels").error,
    formState.labels,
    friendlyErrors.labels
  );

  return {
    errors,
    firstInvalidField:
      FOCUS_ORDER.find((field) => isNonEmptyString(errors[field])) ?? null,
  };
};

export {
  clearCreateInstanceProtoError,
  getCreateInstanceProtoErrors,
  setCreateInstanceProtoField,
  validateCreateInstanceProtoForm,
};
