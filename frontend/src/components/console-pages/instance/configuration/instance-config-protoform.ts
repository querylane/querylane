import { create as createProto } from "@bufbuild/protobuf";
import {
  labelsEqual,
  labelsToEntries,
} from "@/components/console-pages/instance/configuration/instance-config-model";
import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import { normalizeSslNegotiation } from "@/lib/postgres/ssl/enums";
import type { ProtoFormShape } from "@/lib/protobuf-provider/form-values";
import { isNonEmptyString } from "@/lib/value-guards";
import {
  Instance_CredentialState,
  InstanceSchema,
  PostgresConfig_SslMode,
  PostgresConfigSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

type InstanceProtoForm = UseProtoFormReturn<typeof InstanceSchema>;

const DEFAULT_POSTGRES_PORT = 5432;

const createInstanceFormDefaults = (instance: InstanceRecord) =>
  createProto(InstanceSchema, {
    config: createProto(PostgresConfigSchema, {
      database: instance.config?.database ?? "",
      host: instance.config?.host ?? "",
      password: instance.config?.password ?? "",
      port: instance.config?.port ?? DEFAULT_POSTGRES_PORT,
      sslMode: instance.config?.sslMode ?? PostgresConfig_SslMode.PREFER,
      sslNegotiation: normalizeSslNegotiation(instance.config?.sslNegotiation),
      username: instance.config?.username ?? "",
    }),
    displayName: instance.displayName,
    labels: instance.labels,
    name: instance.name,
  });

const normalizeInstanceProtoForm = (form: InstanceProtoForm) => {
  const values: ProtoFormShape<typeof InstanceSchema> = form.getValues();

  const options = {
    shouldDirty: true,
    shouldTouch: false,
    shouldValidate: false,
  } as const;

  form.setValue("displayName", values.displayName.trim(), options);

  form.setValue("config.host", values.config?.host.trim() ?? "", options);

  form.setValue(
    "config.database",
    values.config?.database.trim() ?? "",
    options
  );

  form.setValue(
    "config.username",
    values.config?.username.trim() ?? "",
    options
  );
};

const valuesEqual = (
  path: string,
  current: ReturnType<InstanceProtoForm["createMessage"]>,
  persisted: InstanceRecord
) => {
  const defaults = createInstanceFormDefaults(persisted);

  switch (path) {
    case "display_name": {
      return current.displayName === persisted.displayName;
    }
    case "labels": {
      return labelsEqual(
        labelsToEntries(current.labels),
        labelsToEntries(persisted.labels)
      );
    }
    default: {
      return configValuesEqual(path, current, defaults);
    }
  }
};

const configValuesEqual = (
  path: string,
  current: ReturnType<InstanceProtoForm["createMessage"]>,
  defaults: ReturnType<typeof createInstanceFormDefaults>
) => {
  switch (path) {
    case "config.host": {
      return current.config?.host === defaults.config?.host;
    }
    case "config.port": {
      return current.config?.port === defaults.config?.port;
    }
    case "config.database": {
      return current.config?.database === defaults.config?.database;
    }
    case "config.username": {
      return current.config?.username === defaults.config?.username;
    }
    case "config.password": {
      return false;
    }
    case "config.ssl_mode": {
      return current.config?.sslMode === defaults.config?.sslMode;
    }
    case "config.ssl_negotiation": {
      return current.config?.sslNegotiation === defaults.config?.sslNegotiation;
    }
    default: {
      return true;
    }
  }
};

const createInstanceUpdate = (
  form: InstanceProtoForm,
  persisted: InstanceRecord
) => {
  const instance = form.createMessage();

  const changedPaths = form
    .createUpdateMask()
    .paths.filter((path) => !valuesEqual(path, instance, persisted));

  const repairsUnreadableCredentials =
    persisted.credentialState === Instance_CredentialState.UNREADABLE &&
    changedPaths.includes("config.password");

  const updatePaths = repairsUnreadableCredentials
    ? [...new Set(changedPaths.map((value) => widenConfigPath(value)))]
    : changedPaths;

  return { instance, updatePaths };
};

const widenConfigPath = (path: string) =>
  path.startsWith("config.") ? "config" : path;

const findFirstErrorMessage: (value: unknown) => string | undefined = (
  value
) => {
  const fields = value !== null && typeof value === "object" ? value : {};
  const { message } = "message" in fields ? fields : {};

  if (typeof message === "string") {
    return message;
  }

  let nestedMessage: string | undefined;

  for (const child of Object.values(fields)) {
    const childMessage = findFirstErrorMessage(child);

    if (isNonEmptyString(childMessage)) {
      nestedMessage = childMessage;

      break;
    }
  }

  return nestedMessage;
};

export type { InstanceProtoForm };

export {
  createInstanceFormDefaults,
  createInstanceUpdate,
  findFirstErrorMessage,
  normalizeInstanceProtoForm,
};
