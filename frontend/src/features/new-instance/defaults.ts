import { create as createProto } from "@bufbuild/protobuf";
import type {
  CreateInstanceFormState,
  CreateInstanceLabel,
} from "@/features/new-instance/workflow";
import type { UseProtoFormReturn } from "@/hooks/use-proto-form/use-proto-form";
import {
  formatSslMode,
  formatSslNegotiation,
  toSslMode,
  toSslNegotiation,
} from "@/lib/postgres/ssl/enums";
import type { ProtoFormShape } from "@/lib/protobuf-provider/form-values";
import {
  CreateInstanceSpecSchema,
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
  PostgresConfigSchema,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

type CreateInstanceProtoForm = UseProtoFormReturn<
  typeof CreateInstanceSpecSchema
>;

const labelsToMap = (labels: CreateInstanceLabel[]) => {
  const entries: [string, string][] = [];

  for (const label of labels) {
    const key = label.key.trim();

    if (key.length > 0) {
      entries.push([key, label.value]);
    }
  }

  return Object.fromEntries(entries);
};

const createCreateInstanceDefaultValues = (
  formState: CreateInstanceFormState
) =>
  createProto(CreateInstanceSpecSchema, {
    config: createProto(PostgresConfigSchema, {
      database: formState.database,
      host: formState.host,
      password: formState.password,
      port: Number(formState.port),
      sslMode: toSslMode(formState.sslMode),
      sslNegotiation: toSslNegotiation(formState.sslNegotiation),
      username: formState.username,
    }),
    displayName: formState.displayName,
    labels: labelsToMap(formState.labels),
  });

const readCreateInstanceFormState = ({
  form,
  instanceId,
  labels,
}: {
  form: CreateInstanceProtoForm;
  instanceId: string;
  labels: CreateInstanceLabel[];
}) => {
  const values: ProtoFormShape<typeof CreateInstanceSpecSchema> =
    form.getValues();

  return {
    database: values.config?.database ?? "",
    displayName: values.displayName,
    host: values.config?.host ?? "",
    instanceId,
    labels,
    password: values.config?.password ?? "",
    port:
      typeof values.config?.port === "number" &&
      values.config?.port !== 0 &&
      !Number.isNaN(values.config?.port)
        ? String(values.config.port)
        : "",
    sslMode: formatSslMode(
      values.config?.sslMode ?? PostgresConfig_SslMode.UNSPECIFIED
    ),
    sslNegotiation: formatSslNegotiation(
      values.config?.sslNegotiation ?? PostgresConfig_SslNegotiation.UNSPECIFIED
    ),
    username: values.config?.username ?? "",
  } satisfies CreateInstanceFormState;
};

export type { CreateInstanceProtoForm };

export {
  createCreateInstanceDefaultValues,
  labelsToMap,
  readCreateInstanceFormState,
};
