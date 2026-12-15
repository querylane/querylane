import type { InstanceRecord } from "@/components/console-pages/instance/configuration/instance-record";
import { DEFAULT_POSTGRES_PORT } from "@/components/console-pages/instance/configuration/instance-record";
import type {
  HealthRowDetail,
  HealthRowModel,
} from "@/components/console-pages/instance/health/health-status";
import { describeInstanceConnectionError } from "@/lib/instance/connection-error";
import { formatSslMode, formatSslNegotiation } from "@/lib/postgres/ssl/enums";
import type { DbConnectionStatus } from "@/lib/resources/connection-status";
import type { PostgresConfig } from "@/protogen/querylane/console/v1alpha1/instance_pb";
import {
  PostgresConfig_SslMode,
  PostgresConfig_SslNegotiation,
} from "@/protogen/querylane/console/v1alpha1/instance_pb";

const instanceEndpoint = (instance: InstanceRecord) => {
  const host = instance.config?.host ?? instance.displayName;
  const port = instance.config?.port ?? DEFAULT_POSTGRES_PORT;

  return `${host}:${port}`;
};

const buildConnectedEndpointRow = (instance: InstanceRecord) => {
  const rawSslMode =
    instance.config?.sslMode ?? PostgresConfig_SslMode.UNSPECIFIED;

  const sslMode = formatSslMode(rawSslMode);

  const sslNegotiation = formatSslNegotiation(
    instance.config?.sslNegotiation ?? PostgresConfig_SslNegotiation.UNSPECIFIED
  );

  const tlsDisabled = rawSslMode === PostgresConfig_SslMode.DISABLED;

  return {
    detail: [
      { label: "Endpoint", value: instanceEndpoint(instance) },
      { label: "SSL mode", value: sslMode },
      { label: "SSL negotiation", value: sslNegotiation },
      { label: "Authentication", value: "Credentials accepted" },
    ],
    id: "connection",
    label: "Connection",
    summary: tlsDisabled
      ? `${instanceEndpoint(instance)} · TLS disabled (plaintext) · credentials accepted`
      : `${instanceEndpoint(instance)} · TLS ${sslMode} · credentials accepted`,
    tone: tlsDisabled ? "warning" : "ok",
  } satisfies HealthRowModel;
};

const buildTlsConfigRow = (config: PostgresConfig | undefined) => {
  const sslMode = config?.sslMode ?? PostgresConfig_SslMode.UNSPECIFIED;
  const mode = formatSslMode(sslMode);

  const negotiation = formatSslNegotiation(
    config?.sslNegotiation ?? PostgresConfig_SslNegotiation.UNSPECIFIED
  );

  const detail: HealthRowDetail[] = [
    { label: "SSL mode", value: mode },
    { label: "SSL negotiation", value: negotiation },
  ];

  if (sslMode === PostgresConfig_SslMode.DISABLED) {
    return {
      detail,
      id: "tls",
      label: "TLS",
      summary: "Disabled in the saved configuration",
      tone: "warning",
    } satisfies HealthRowModel;
  }

  if (sslMode === PostgresConfig_SslMode.REQUIRE) {
    return {
      detail,
      id: "tls",
      label: "TLS",
      summary: `${mode} · encrypted transport required`,
      tone: "ok",
    } satisfies HealthRowModel;
  }

  if (
    sslMode === PostgresConfig_SslMode.VERIFY_CA ||
    sslMode === PostgresConfig_SslMode.VERIFY_FULL
  ) {
    return {
      detail,
      id: "tls",
      label: "TLS",
      summary: `${mode} · certificate verification required`,
      tone: "ok",
    } satisfies HealthRowModel;
  }

  return {
    detail,
    id: "tls",
    label: "TLS",
    summary: `${mode} · may fall back to plaintext`,
    tone: "muted",
  } satisfies HealthRowModel;
};

const buildDisconnectedDiagnosticRows = ({
  connectionStatus,
  instance,
}: {
  connectionStatus: DbConnectionStatus;
  instance: InstanceRecord;
}) => {
  const endpoint = instanceEndpoint(instance);
  const connectionError = instance.connectionError.trim();

  if (connectionStatus === "error") {
    const presentation = describeInstanceConnectionError(connectionError);

    return [
      {
        detail: [
          { label: "Endpoint", value: endpoint },
          { label: "Error", value: presentation.summary },
        ],
        id: "tcp",
        label: "TCP",
        summary: presentation.title,
        tone: "error",
      },
      {
        detail: [
          {
            label: "Reason",
            value: presentation.retryGuidance,
          },
        ],
        id: "authentication",
        label: "Authentication",
        summary: "No authenticated session",
        tone: "error",
      },
      buildTlsConfigRow(instance.config),
    ] satisfies HealthRowModel[];
  }

  return [
    {
      detail: [
        { label: "Endpoint", value: endpoint },
        {
          label: "Status",
          value: "Awaiting a successful instance connection.",
        },
      ],
      id: "tcp",
      label: "TCP",
      summary: "Not checked yet",
      tone: "muted",
    },
    {
      detail: [
        { label: "Status", value: "No successful authentication recorded." },
      ],
      id: "authentication",
      label: "Authentication",
      summary: "Not checked yet",
      tone: "muted",
    },
    buildTlsConfigRow(instance.config),
  ] satisfies HealthRowModel[];
};

export { buildConnectedEndpointRow, buildDisconnectedDiagnosticRows };
